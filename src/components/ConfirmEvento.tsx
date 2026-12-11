import { useEffect, useState } from 'react'
import type { Rascunho, Recorrencia, TipoEvento } from '../lib/types'
import { deInput, paraInput, rotuloAntecedencia } from '../lib/datas'
import { useEquipe } from '../lib/equipe'
import { listarAuditorioEntre } from '../lib/api'
import { conflitos, dataDoEvento, DURACAO_PADRAO_MIN, DURACOES_MIN, duracaoMin, faixaHorario, fimPorDuracao, rotuloDuracao } from '../lib/auditorio'
import type { Evento } from '../lib/types'
import { diasCitados, mesmoDiaNoFuturo, outrosDiasDoMes } from '../lib/fala'

const ANTECEDENCIAS = [0, 5, 10, 15, 30, 60, 120, 1440]

/** Se a IA devolver um valor fora da lista (ex.: 45 min), ele entra nas opções; senão o select mostraria outro valor e salvaria este. */
function opcoesAntecedencia(atual: number) {
  return ANTECEDENCIAS.includes(atual) ? ANTECEDENCIAS : [...ANTECEDENCIAS, atual].sort((a, b) => a - b)
}

type Props = {
  rascunho: Rascunho
  salvando: boolean
  /** extras = inícios (ISO) dos outros dias citados na fala ("dias 11 e 25"), um evento para cada */
  onSalvar: (r: Rascunho, extras?: string[]) => void
  onDescartar: () => void
  /** textos dos botões (na edição: "Salvar alterações" / "Cancelar") */
  rotuloSalvar?: string
  rotuloDescartar?: string
  /** esconde "Repetir" (na edição de um compromisso já salvo a série é tratada à parte) */
  semRepetir?: boolean
  /** na edição: o próprio evento não conta como choque de horário */
  eventoId?: string
}

/** Tela de conferência: a IA erra às vezes, então nada é salvo sem o "ok" da pessoa. */
export function ConfirmEvento({ rascunho, salvando, onSalvar, onDescartar, rotuloSalvar = 'Salvar', rotuloDescartar = 'Descartar', semRepetir = false, eventoId }: Props) {
  const [titulo, setTitulo] = useState(rascunho.titulo)
  const [descricao, setDescricao] = useState(rascunho.descricao ?? '')
  const [inicio, setInicio] = useState(paraInput(rascunho.inicio))
  const [antes, setAntes] = useState(rascunho.lembrar_min_antes)
  const [recorrencia, setRecorrencia] = useState<Recorrencia>(rascunho.recorrencia)
  const [responsavel, setResponsavel] = useState<string>(rascunho.responsavel ?? '')
  const [tipo, setTipo] = useState<TipoEvento>(rascunho.tipo ?? 'compromisso')
  const [duracao, setDuracao] = useState(() =>
    rascunho.fim ? duracaoMin({ inicio: rascunho.inicio, fim: rascunho.fim }) : DURACAO_PADRAO_MIN,
  )
  const [choques, setChoques] = useState<Evento[]>([])
  const [desmarcados, setDesmarcados] = useState<Set<string>>(new Set())
  const equipe = useEquipe()
  const auditorio = tipo === 'auditorio'
  const inicioIso = inicio ? deInput(inicio) : null
  const fimIso = inicioIso ? fimPorDuracao(inicioIso, duracao) : null
  // data no passado (a IA às vezes erra o ano): oferece o mesmo dia no futuro
  const passou = !!inicioIso && new Date(inicioIso) < new Date()
  const noFuturo = passou && inicioIso ? mesmoDiaNoFuturo(inicioIso) : null
  // "dias 11 e 25": um evento para cada dia citado (só ao gravar, não na edição)
  const outros = !eventoId && inicioIso ? outrosDiasDoMes(inicioIso, diasCitados(rascunho.transcricao)) : []
  const extras = outros.filter((x) => !desmarcados.has(x))

  // choque de horário no auditório: confere a cada mudança de horário/duração
  useEffect(() => {
    if (!auditorio || !inicioIso || !fimIso) return setChoques([])
    let vivo = true
    const t = window.setTimeout(() => {
      const ini = new Date(inicioIso)
      listarAuditorioEntre(new Date(ini.getTime() - 86_400_000), new Date(fimIso))
        .then((evs) => vivo && setChoques(conflitos({ id: eventoId, inicio: inicioIso, fim: fimIso }, evs)))
        .catch(() => vivo && setChoques([]))
    }, 300)
    return () => {
      vivo = false
      window.clearTimeout(t)
    }
  }, [auditorio, inicioIso, fimIso, eventoId])

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        onSalvar({
          ...rascunho,
          titulo: titulo.trim(),
          descricao: descricao.trim() || null,
          inicio: deInput(inicio),
          fim: auditorio ? fimPorDuracao(deInput(inicio), duracao) : rascunho.fim,
          lembrar_min_antes: antes,
          recorrencia,
          responsavel: responsavel || null,
          tipo,
        }, extras)
      }}
    >
      {rascunho.transcricao && <blockquote className="transcricao">“{rascunho.transcricao}”</blockquote>}

      <div className="segmentado segmentado--2 tipo-evento" role="group" aria-label="O que é">
        <button type="button" aria-pressed={tipo === 'compromisso'} onClick={() => setTipo('compromisso')}>
          Compromisso
        </button>
        <button type="button" aria-pressed={tipo === 'auditorio'} onClick={() => setTipo('auditorio')}>
          Evento no auditório
        </button>
      </div>

      {(equipe.length > 0 || responsavel) && (
        <label>
          De quem é
          <select value={responsavel} onChange={(e) => setResponsavel(e.target.value)}>
            <option value="">Meu</option>
            {[...new Set([...equipe, ...(responsavel ? [responsavel] : [])])].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}

      <label>
        Título
        <input value={titulo} onChange={(e) => setTitulo(e.target.value)} required />
      </label>

      <label>
        Quando
        <input type="datetime-local" value={inicio} onChange={(e) => setInicio(e.target.value)} required />
      </label>

      {passou && (
        <div className="aviso-data" role="alert">
          <strong>Essa data já passou — confira o dia e o ano.</strong>
          {noFuturo && (
            <button type="button" className="btn btn--sec" onClick={() => setInicio(paraInput(noFuturo))}>
              Mudar para {new Date(noFuturo).toLocaleDateString('pt-BR')}
            </button>
          )}
        </div>
      )}

      {outros.length > 0 && (
        <fieldset className="outros-dias">
          <legend>A fala cita outros dias. Criar também em:</legend>
          {outros.map((x) => (
            <label key={x} className="outros-dias__item">
              <input
                type="checkbox"
                checked={!desmarcados.has(x)}
                onChange={(e) =>
                  setDesmarcados((d) => {
                    const n = new Set(d)
                    if (e.target.checked) n.delete(x)
                    else n.add(x)
                    return n
                  })
                }
              />
              {dataDoEvento(x)}
            </label>
          ))}
        </fieldset>
      )}

      {auditorio && (
        <label>
          Duração
          <select value={duracao} onChange={(e) => setDuracao(Number(e.target.value))}>
            {(DURACOES_MIN.includes(duracao) ? DURACOES_MIN : [...DURACOES_MIN, duracao].sort((a, b) => a - b)).map((m) => (
              <option key={m} value={m}>
                {rotuloDuracao(m)}
              </option>
            ))}
          </select>
          {fimIso && <span className="form__dica">Termina {dataDoEvento(fimIso)}</span>}
        </label>
      )}

      {auditorio && choques.length > 0 && (
        <div className="aviso-choque" role="alert">
          <strong>Choque de horário no auditório</strong>
          <ul>
            {choques.map((c) => (
              <li key={c.id}>
                “{c.titulo}” · {new Date(c.inicio).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}, {faixaHorario(c)}
              </li>
            ))}
          </ul>
          <small>Ajuste o horário ou a duração, ou salve mesmo assim.</small>
        </div>
      )}

      <label>
        Avisar antes
        <select value={antes} onChange={(e) => setAntes(Number(e.target.value))}>
          {opcoesAntecedencia(antes).map((m) => (
            <option key={m} value={m}>
              {rotuloAntecedencia(m)}
            </option>
          ))}
        </select>
      </label>

      {!semRepetir && (
      <label>
        Repetir
        <select value={recorrencia ?? ''} onChange={(e) => setRecorrencia((e.target.value || null) as Recorrencia)}>
          <option value="">Não repete</option>
          <option value="diaria">Todo dia</option>
          <option value="semanal">Toda semana</option>
          <option value="mensal">Todo mês</option>
        </select>
      </label>
      )}

      <label>
        Detalhes
        <textarea rows={3} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
      </label>

      <div className="form__acoes">
        <button type="button" className="btn btn--sec" onClick={onDescartar} disabled={salvando}>
          {rotuloDescartar}
        </button>
        <button type="submit" className="btn" disabled={salvando}>
          {salvando
            ? 'Salvando…'
            : auditorio && choques.length
              ? 'Salvar mesmo assim'
              : extras.length
                ? `Salvar ${extras.length + 1} eventos`
                : rotuloSalvar}
        </button>
      </div>
    </form>
  )
}
