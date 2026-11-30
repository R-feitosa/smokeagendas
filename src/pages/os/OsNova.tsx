import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { SeletorApartamento } from '../../components/SeletorApartamento'
import { useEquipe } from '../../lib/equipe'
import { meuNome } from '../../lib/api'
import { criarOS, enviarFoto } from '../../lib/os'

/**
 * Abrir OS — formulário básico: Apartamento (opcional), Funcionário, Problema, Relato e a foto do ANTES.
 * A foto é obrigatória para abrir (é a prova do problema); para fechar, a OS
 * exige a foto do problema resolvido (tela da OS).
 */
export function OsNova() {
  const navigate = useNavigate()
  // vindo da aba Apartamentos ("Abrir OS"), o apartamento já vem escolhido
  const [params] = useSearchParams()
  const [unidadeId, setUnidadeId] = useState(params.get('unidade') ?? '')
  const equipe = useEquipe()
  // quem resolve: a própria pessoa logada (ex.: Saulo) + a equipe dela
  const [eu, setEu] = useState<string | null>(null)
  useEffect(() => {
    meuNome().then(setEu).catch(() => {})
  }, [])
  const pessoas = [...new Set([eu, ...equipe].filter((n): n is string => !!n))]
  const input = useRef<HTMLInputElement>(null)
  const [funcionario, setFuncionario] = useState('')
  const [problema, setProblema] = useState('')
  const [relato, setRelato] = useState('')
  const [fotos, setFotos] = useState<File[]>([])
  const [previas, setPrevias] = useState<string[]>([])
  const [salvando, setSalvando] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  // miniaturas locais das fotos escolhidas (liberadas ao trocar/sair)
  useEffect(() => {
    const urls = fotos.map((f) => URL.createObjectURL(f))
    setPrevias(urls)
    return () => urls.forEach((u) => URL.revokeObjectURL(u))
  }, [fotos])

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!fotos.length) {
      setErro('Anexe ao menos uma foto do problema (antes).')
      return
    }
    setErro(null)
    setSalvando('Abrindo a OS…')
    try {
      const os = await criarOS({
        unidade_id: unidadeId || null,
        tecnico: funcionario.trim() || null,
        problema: problema.trim(),
        observacoes: relato.trim() || null,
      })
      for (let i = 0; i < fotos.length; i++) {
        setSalvando(`Enviando foto ${i + 1} de ${fotos.length}…`)
        try {
          await enviarFoto(os, 'antes', fotos[i])
        } catch {
          // a OS já existe: segue para ela, onde dá para reenviar a foto que falhou
          navigate(`/os/${os.id}`, { replace: true, state: { aviso: 'A OS foi aberta, mas uma foto não subiu. Anexe de novo.' } })
          return
        }
      }
      navigate(`/os/${os.id}`, { replace: true })
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível abrir a OS')
      setSalvando(null)
    }
  }

  return (
    <section>
      {params.get('unidade') ? (
        <Link to="/apartamentos" className="voltar">← Apartamentos</Link>
      ) : (
        <Link to="/os" className="voltar">← Ordens de Serviço</Link>
      )}
      <h2>Nova OS</h2>
      <p className="sub os__datas">O número da OS é gerado ao salvar.</p>

      <form className="form os-basica" onSubmit={salvar}>
        <label>
          Apartamento
          <SeletorApartamento valor={unidadeId} onMudar={setUnidadeId} disabled={!!salvando} />
        </label>

        <div className="os-basica__quem">
          <label htmlFor="os-funcionario">Quem vai resolver</label>
          {pessoas.length > 0 && (
            <div className="chips" role="group" aria-label="Escolher quem vai resolver">
              {pessoas.map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`chip ${funcionario.trim() === n ? 'chip--on' : ''}`}
                  aria-pressed={funcionario.trim() === n}
                  onClick={() => setFuncionario(n)}
                >
                  {n === eu ? `${n} (eu)` : n}
                </button>
              ))}
            </div>
          )}
          <input
            id="os-funcionario"
            value={funcionario}
            onChange={(e) => setFuncionario(e.target.value)}
            placeholder={pessoas.length ? 'ou digite outro nome' : 'Nome de quem vai resolver'}
            maxLength={120}
            required
          />
        </div>

        <label>
          Problema
          <input
            value={problema}
            onChange={(e) => setProblema(e.target.value)}
            placeholder="Ex.: Vazamento na pia da cozinha"
            maxLength={200}
            required
          />
        </label>

        <fieldset className="os-basica__fotos">
          <legend>Foto do antes</legend>
          {previas.length > 0 && (
            <ul className="fotos__grade">
              {previas.map((u, i) => (
                <li key={u} className="foto">
                  <img src={u} alt={`Foto do antes ${i + 1}`} />
                  <button
                    type="button"
                    className="os-basica__tirar"
                    aria-label="Tirar esta foto"
                    onClick={() => setFotos(fotos.filter((_, j) => j !== i))}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="btn btn--sec btn--bloco" onClick={() => input.current?.click()} disabled={!!salvando}>
            📷 {fotos.length ? 'Adicionar outra foto' : 'Tirar ou escolher foto'}
          </button>
          <input
            ref={input}
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            hidden
            onChange={(e) => {
              const novas = Array.from(e.target.files ?? [])
              if (novas.length) setFotos([...fotos, ...novas].slice(0, 10))
              e.target.value = ''
            }}
          />
        </fieldset>

        <label>
          Relato do problema
          <textarea
            rows={5}
            value={relato}
            onChange={(e) => setRelato(e.target.value)}
            placeholder="O que aconteceu, onde, desde quando…"
            maxLength={4000}
          />
        </label>

        {erro && <p className="erro">{erro}</p>}
        <button type="submit" className="btn btn--bloco" disabled={!!salvando}>
          {salvando ?? 'Abrir OS'}
        </button>
      </form>
    </section>
  )
}
