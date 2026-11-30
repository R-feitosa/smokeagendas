import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { gastosProntos, PerguntaGastos, ResumoGastos, type RespostaGastos } from '../../components/OsGastos'
import { SeletorApartamento } from '../../components/SeletorApartamento'
import { enviarFoto, excluirFoto, listarFotos, listarHistorico, mudarStatus, obterOS, ROTULO_STATUS, descreverHistorico, vincularUnidade } from '../../lib/os'
import type { FotoOS, HistoricoOS, MomentoFoto, OrdemServico } from '../../lib/types'

const dataHora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—'

/**
 * Tela da OS (versão básica):
 *   dados (funcionário, problema, relato) → foto do ANTES → FECHAR com a foto do problema resolvido.
 * Fechada, a OS vai para o Arquivo e fica só para consulta (o banco trava edição e fotos).
 */
export function OsDetalhe() {
  const { id = '' } = useParams()
  const { state } = useLocation() as { state?: { aviso?: string } }
  const [os, setOs] = useState<OrdemServico | null>(null)
  const [fotos, setFotos] = useState<FotoOS[]>([])
  const [hist, setHist] = useState<HistoricoOS[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(state?.aviso ?? null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [gerandoPdf, setGerandoPdf] = useState(false)
  const [trocandoApto, setTrocandoApto] = useState(false)
  const [gastos, setGastos] = useState<RespostaGastos>({ teve: null, linhas: [] })

  const carregar = useCallback(async () => {
    try {
      const [o, f, h] = await Promise.all([obterOS(id), listarFotos(id), listarHistorico(id)])
      setOs(o)
      setFotos(f)
      setHist(h)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao carregar')
    }
  }, [id])

  useEffect(() => {
    carregar()
  }, [carregar])

  if (erro && !os) return <p className="erro">{erro}</p>
  if (!os) return <p>Carregando…</p>

  const fechada = os.status === 'concluida'
  const travada = fechada || os.status === 'cancelada'
  const antes = fotos.filter((f) => f.momento === 'antes')
  const depois = fotos.filter((f) => f.momento === 'depois')

  async function anexar(momento: MomentoFoto, arquivos: File[]) {
    setErro(null)
    setAviso(null)
    try {
      for (let i = 0; i < arquivos.length; i++) {
        setOcupado(`Enviando foto ${i + 1} de ${arquivos.length}…`)
        await enviarFoto(os!, momento, arquivos[i])
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao enviar a foto')
    } finally {
      setOcupado(null)
      carregar()
    }
  }

  async function remover(f: FotoOS) {
    if (!window.confirm('Remover esta foto? A remoção fica registrada no histórico.')) return
    setErro(null)
    try {
      await excluirFoto(f)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao remover')
    } finally {
      carregar()
    }
  }

  async function trocarApto(unidadeId: string) {
    setErro(null)
    setOcupado('Salvando…')
    try {
      setOs(await vincularUnidade(os!.id, unidadeId || null))
      setTrocandoApto(false)
      setHist(await listarHistorico(os!.id))
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível trocar o apartamento')
    } finally {
      setOcupado(null)
    }
  }

  async function fechar() {
    const g = gastosProntos(gastos)
    if (!g) return
    if (!window.confirm('Fechar a OS? Ela vai para o Arquivo e não poderá mais ser alterada.')) return
    setErro(null)
    setOcupado('Fechando…')
    try {
      // fecha e grava os gastos na mesma operação (o banco confere tudo junto)
      setOs(await mudarStatus(os!.id, 'concluida', g))
      setAviso('OS fechada e guardada no Arquivo.')
      setHist(await listarHistorico(os!.id))
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível fechar a OS')
    } finally {
      setOcupado(null)
    }
  }

  async function pdf() {
    setGerandoPdf(true)
    setErro(null)
    try {
      const [frescas, historico] = await Promise.all([listarFotos(os!.id), listarHistorico(os!.id)])
      const { gerarPdfOS, entregarPdf } = await import('../../lib/osPdf')
      await entregarPdf(await gerarPdfOS(os!, frescas, historico), `${os!.numero}.pdf`)
    } catch {
      setErro('Não foi possível gerar o PDF. Tente de novo.')
    } finally {
      setGerandoPdf(false)
    }
  }

  return (
    <section className="os-basica">
      <Link to={fechada ? '/os?ver=arquivo' : '/os'} className="voltar">
        ← {fechada ? 'Arquivo de OS' : 'Ordens de Serviço'}
      </Link>
      <div className="os__topo">
        <h2>{os.numero}</h2>
        <span className={`status status--${os.status}`}>{fechada ? 'Resolvida' : ROTULO_STATUS[os.status]}</span>
      </div>
      <p className="sub os__datas">
        Aberta {dataHora(os.aberta_em)}
        {os.concluida_em && <> · fechada {dataHora(os.concluida_em)}</>}
      </p>

      {erro && <p className="erro">{erro}</p>}
      {aviso && <p className="ok">{aviso}</p>}
      {os.status === 'cancelada' && <p className="aviso">OS cancelada: {os.motivo_cancelamento}</p>}

      <dl className="os-basica__dados">
        <div>
          <dt>Apartamento</dt>
          {trocandoApto ? (
            <dd className="form">
              <SeletorApartamento valor={os.unidade_id ?? ''} onMudar={trocarApto} disabled={!!ocupado} />
              <button type="button" className="os-basica__link" onClick={() => setTrocandoApto(false)}>cancelar</button>
            </dd>
          ) : (
            <dd>
              {os.unidade_rotulo ?? 'Sem apartamento'}
              {!travada && (
                <button type="button" className="os-basica__link" onClick={() => setTrocandoApto(true)}>
                  {os.unidade_id ? 'trocar' : 'vincular'}
                </button>
              )}
            </dd>
          )}
        </div>
        <div>
          <dt>Quem resolve</dt>
          <dd>{os.tecnico || '—'}</dd>
        </div>
        <div>
          <dt>Problema</dt>
          <dd>{os.problema}</dd>
        </div>
        {(os.observacoes || !travada) && (
          <div>
            <dt>Relato do problema</dt>
            <dd className="os-basica__relato">{os.observacoes || '—'}</dd>
          </div>
        )}
      </dl>

      <BlocoFotos
        titulo="Foto do antes"
        fotos={antes}
        podeMexer={!travada && !ocupado}
        onAnexar={(a) => anexar('antes', a)}
        onRemover={remover}
      />

      {fechada ? (
        <>
          <BlocoFotos titulo="Foto do problema resolvido" fotos={depois} podeMexer={false} onAnexar={() => {}} onRemover={() => {}} />
          <ResumoGastos teve={os.teve_gasto} gastos={os.gastos ?? []} total={os.gasto_total ?? 0} />
        </>
      ) : (
        !travada && (
          <div className="os-basica__fechar">
            <h3 className="secao">Fechar OS</h3>
            <p className="sub os__datas">Para fechar, envie a foto do problema já resolvido e diga se teve gasto.</p>
            <BlocoFotos
              titulo="Foto do problema resolvido"
              fotos={depois}
              podeMexer={!ocupado}
              onAnexar={(a) => anexar('depois', a)}
              onRemover={remover}
              semMoldura
            />
            <PerguntaGastos valor={gastos} onMudar={setGastos} disabled={!!ocupado} />
            {ocupado && <p className="sub">{ocupado}</p>}
            <button
              className="btn btn--ok btn--bloco"
              disabled={!!ocupado || depois.length === 0 || antes.length === 0 || !gastosProntos(gastos)}
              onClick={fechar}
            >
              ✓ Fechar OS
            </button>
            {antes.length === 0 && <p className="erro">Falta a foto do antes.</p>}
            {antes.length > 0 && depois.length === 0 && <p className="vazio">O botão libera depois da foto do problema resolvido.</p>}
            {antes.length > 0 && depois.length > 0 && !gastosProntos(gastos) && (
              <p className="vazio">{gastos.teve === null ? 'Responda se teve algum gasto.' : 'Preencha com o quê e quanto foi gasto.'}</p>
            )}
          </div>
        )
      )}

      {fechada && (
        <button className="btn btn--sec btn--bloco" disabled={gerandoPdf} onClick={pdf}>
          {gerandoPdf ? 'Gerando PDF…' : '📄 Baixar registro em PDF'}
        </button>
      )}

      <details className="os-basica__historico">
        <summary>Histórico ({hist.length})</summary>
        <ul className="historico">
          {hist.map((h) => (
            <li key={h.id}>
              <time>{dataHora(h.quando)}</time> {descreverHistorico(h)}
              {h.autor_nome && <small> · {h.autor_nome}</small>}
            </li>
          ))}
        </ul>
      </details>
    </section>
  )
}

function BlocoFotos({
  titulo, fotos, podeMexer, onAnexar, onRemover, semMoldura = false,
}: {
  titulo: string
  fotos: FotoOS[]
  podeMexer: boolean
  onAnexar: (arquivos: File[]) => void
  onRemover: (f: FotoOS) => void
  semMoldura?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className={semMoldura ? 'os-basica__bloco os-basica__bloco--solto' : 'os-basica__bloco'}>
      <strong>{titulo}</strong>
      {fotos.length > 0 ? (
        <ul className="fotos__grade">
          {fotos.map((f) => (
            <li key={f.id} className="foto">
              <a href={f.url} target="_blank" rel="noreferrer">
                {f.url ? <img src={f.url} alt={titulo} loading="lazy" /> : <span>sem prévia</span>}
              </a>
              <small>{new Date(f.criado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</small>
              {podeMexer && (
                <button type="button" className="os-basica__tirar" aria-label="Remover foto" onClick={() => onRemover(f)}>
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        !podeMexer && <p className="vazio">Sem foto.</p>
      )}
      {podeMexer && (
        <>
          <button type="button" className="btn btn--sec btn--bloco" onClick={() => input.current?.click()}>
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
              const a = Array.from(e.target.files ?? [])
              e.target.value = ''
              if (a.length) onAnexar(a)
            }}
          />
        </>
      )}
    </div>
  )
}
