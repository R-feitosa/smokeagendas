import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ContratoDocumento } from '../../components/contratos/ContratoDocumento'
import { IconeBaixar, IconeLapis, IconeLixeira } from '../../components/Icones'
import { mudarStatusUnidade } from '../../lib/api'
import { excluirContrato, listarImoveis, marcarEnviado, obterContrato, type Contrato, type ImovelContrato } from '../../lib/contratos/api'
import { gerarPdf, gerarWord, linkWhatsApp } from '../../lib/contratos/arquivos'
import { telefoneWhats, textoDoCampo } from '../../lib/contratos/modelo'
import { montarDocumento } from '../../lib/contratos/render'
import { baixar, enviar, podeEnviarArquivo } from '../../lib/pdfVistoria'

const dataHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

const IconeWhats = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.1 5.1 0 0 0 1.1 2.7 11.7 11.7 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z" />
  </svg>
)

/** Contrato gerado: prévia, enviar o PDF pelo WhatsApp, baixar PDF/Word, corrigir, usar como base. */
export function ContratoDetalhe() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [contrato, setContrato] = useState<Contrato | null>(null)
  const [imovel, setImovel] = useState<ImovelContrato | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<'agora' | 'erro' | null>(null)
  const [fazendo, setFazendo] = useState<'whats' | 'pdf' | 'word' | 'excluir' | 'ocupar' | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  // iPhone: o "Compartilhar" só abre logo depois de um toque; se gerar o PDF demorou, guardamos o
  // arquivo e pedimos um segundo toque (sem gerar de novo)
  const [pdfPronto, setPdfPronto] = useState<File | null>(null)

  useEffect(() => {
    obterContrato(id)
      .then(async (c) => {
        setContrato(c)
        if (c.unidade_id) setImovel((await listarImoveis().catch(() => [])).find((i) => i.unidade_id === c.unidade_id) ?? null)
      })
      .catch(() => setErro('Não foi possível abrir o contrato (pode ter sido excluído).'))
  }, [id])

  const doc = useMemo(() => (contrato ? montarDocumento(contrato.modelo, contrato.valores) : []), [contrato])

  if (erro)
    return (
      <section className="ct">
        <Link to="/contratos" className="voltar">‹ Contratos</Link>
        <p className="erro">{erro}</p>
      </section>
    )
  if (!contrato) return <p className="vazio">Carregando…</p>
  const c = contrato

  const ctx = { modelo: c.modelo, valores: c.valores }
  const campoTel = c.modelo.campos.find((x) => x.tipo === 'telefone')
  const campoNome = c.modelo.campos.find((x) => /^(locatario|contratante)(_nome)?$/.test(x.chave))
  const telefone = campoTel ? telefoneWhats(textoDoCampo(ctx, campoTel.chave)) : null
  const primeiroNome = campoNome ? textoDoCampo(ctx, campoNome.chave).trim().split(/\s+/)[0] : ''
  const mensagem = `Olá${primeiroNome ? `, ${primeiroNome}` : ''}! Segue o contrato (${c.modelo.nome}) para conferência e assinatura. Qualquer dúvida, estamos à disposição. Feitosa Participações Imobiliárias`

  async function marcarComoEnviado() {
    await marcarEnviado(c.id).catch(() => undefined)
    setContrato({ ...c, enviado_em: new Date().toISOString() })
  }

  /** Segundo toque (iPhone): o PDF já está pronto, só abre o Compartilhar. */
  async function enviarPronto(arquivo: File) {
    setAviso(null)
    try {
      if (await enviar(arquivo, mensagem)) {
        setPdfPronto(null)
        await marcarComoEnviado()
      }
    } catch {
      baixar(arquivo)
      setPdfPronto(null)
      setAviso('Este aparelho não abriu o compartilhamento: o PDF foi baixado. Anexe no WhatsApp (clipe › Documento).')
    }
  }

  async function whats() {
    setFazendo('whats')
    setAviso(null)
    setPdfPronto(null)
    try {
      const arquivo = await gerarPdf(doc, c.titulo)
      let foi = false
      if (podeEnviarArquivo(arquivo)) {
        // celular: abre o "Compartilhar" com o PDF anexado; a pessoa escolhe o WhatsApp e o contato
        try {
          foi = await enviar(arquivo, mensagem)
        } catch (e) {
          if ((e as Error)?.name !== 'NotAllowedError') throw e
          setPdfPronto(arquivo) // iPhone recusou abrir sem um toque novo
          return
        }
      } else {
        // computador: baixa o PDF e abre a conversa no WhatsApp; é só arrastar o arquivo
        baixar(arquivo)
        window.open(linkWhatsApp(telefone, mensagem), '_blank', 'noopener')
        setAviso('O PDF foi baixado. No WhatsApp que abriu, anexe o arquivo (clipe › Documento) e envie.')
        foi = true
      }
      if (foi) await marcarComoEnviado()
    } catch {
      setAviso('Não foi possível gerar o PDF. Tente de novo.')
    } finally {
      setFazendo(null)
    }
  }

  async function baixarArquivo(tipo: 'pdf' | 'word') {
    setFazendo(tipo)
    setAviso(null)
    try {
      baixar(tipo === 'pdf' ? await gerarPdf(doc, c.titulo) : await gerarWord(doc, c.titulo))
    } catch {
      setAviso('Não foi possível gerar o arquivo. Tente de novo.')
    } finally {
      setFazendo(null)
    }
  }

  async function excluir() {
    if (!window.confirm('Excluir este contrato? Ele some da lista para todos. (O PDF já enviado continua com o cliente.)')) return
    setFazendo('excluir')
    try {
      await excluirContrato(c.id)
      navigate('/contratos', { replace: true })
    } catch {
      setAviso('Não foi possível excluir.')
      setFazendo(null)
    }
  }

  async function ocupar() {
    if (!imovel) return
    setFazendo('ocupar')
    try {
      await mudarStatusUnidade(imovel.unidade_id, 'ocupado')
      setOcupado('agora')
    } catch {
      setOcupado('erro')
    } finally {
      setFazendo(null)
    }
  }

  const ocupado_ = imovel?.status === 'ocupado' || ocupado === 'agora'

  return (
    <section className="ct">
      <Link to="/contratos" className="voltar">‹ Contratos</Link>
      <h2 className="ct-titulo">{c.titulo}</h2>
      <p className="sub">
        Feito em {dataHora(c.criado_em)}
        {c.criado_por_nome ? ` por ${c.criado_por_nome}` : ''}
        {c.enviado_em ? ` · enviado em ${dataHora(c.enviado_em)}` : ''}
      </p>

      <div className="ct-enviar">
        <button type="button" className="btn ct-whats" onClick={whats} disabled={fazendo !== null}>
          <IconeWhats /> {fazendo === 'whats' ? 'Gerando PDF…' : c.enviado_em ? 'Enviar de novo pelo WhatsApp' : 'Enviar PDF pelo WhatsApp'}
        </button>
        <div className="ct-enviar__mais">
          <button type="button" className="btn btn--sec btn--icone" onClick={() => baixarArquivo('pdf')} disabled={fazendo !== null}>
            <IconeBaixar /> {fazendo === 'pdf' ? 'Gerando…' : 'PDF'}
          </button>
          <button type="button" className="btn btn--sec btn--icone" onClick={() => baixarArquivo('word')} disabled={fazendo !== null}>
            <IconeBaixar /> {fazendo === 'word' ? 'Gerando…' : 'Word'}
          </button>
          <Link to={`/contratos/${c.id}/editar`} className="btn btn--sec btn--icone">
            <IconeLapis /> Corrigir
          </Link>
        </div>
        {pdfPronto && (
          <div className="ct-pronto">
            <p className="ok">PDF pronto. Toque para escolher o WhatsApp e o contato.</p>
            <button type="button" className="btn ct-whats" onClick={() => enviarPronto(pdfPronto)}>
              <IconeWhats /> Enviar o PDF agora
            </button>
          </div>
        )}
                {aviso && (
          <p className="ct-aviso" role="status">
            {aviso}
          </p>
        )}
        {imovel && !ocupado_ && (
          <button type="button" className="btn btn--sec ct-ocupar" onClick={ocupar} disabled={fazendo !== null}>
            {fazendo === 'ocupar' ? 'Marcando…' : `Marcar ${imovel.rotulo} como ocupado`}
          </button>
        )}
        {ocupado === 'agora' && <p className="ct-aviso ct-aviso--ok">{imovel?.rotulo} marcado como ocupado.</p>}
        {ocupado === 'erro' && <p className="erro">Não foi possível mudar o status do imóvel.</p>}
      </div>

      <div className="ct-folha">
        <ContratoDocumento doc={doc} />
      </div>

      <div className="ct-rodape">
        <Link to={`/contratos/novo?base=${c.id}`} className="btn btn--sec">
          Usar como base para outro
        </Link>
        <button type="button" className="btn btn--sec ct-excluir btn--icone" onClick={excluir} disabled={fazendo !== null}>
          <IconeLixeira /> Excluir
        </button>
      </div>
    </section>
  )
}
