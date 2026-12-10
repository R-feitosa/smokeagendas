import { Fragment } from 'react'
import { trechos, type DocBloco } from '../../lib/contratos/render'
import timbreUrl from '../../assets/timbre-feitosa.png'

const Rico = ({ texto }: { texto: string }) => (
  <>
    {trechos(texto).map((t, i) =>
      t.texto.split('\n').map((linha, j) => (
        <Fragment key={`${i}-${j}`}>
          {j > 0 && <br />}
          {t.negrito ? <strong>{linha}</strong> : linha}
        </Fragment>
      )),
    )}
  </>
)

/** Prévia do contrato na tela, no mesmo desenho do PDF (folha branca com o timbre). */
export function ContratoDocumento({ doc }: { doc: DocBloco[] }) {
  return (
    <article className="contrato-doc" aria-label="Prévia do contrato">
      <img className="contrato-doc__timbre" src={timbreUrl} alt="Feitosa Participações Imobiliárias" />
      {doc.map((b, i) => {
        switch (b.t) {
          case 'titulo':
            return <h3 key={i} className="contrato-doc__titulo">{b.texto}</h3>
          case 'subtitulo':
            return <h4 key={i} className="contrato-doc__sub">{b.texto}</h4>
          case 'p':
            return (
              <p key={i} className={`contrato-doc__p contrato-doc__p--${b.alinhar}`} style={b.recuo ? { marginLeft: `${b.recuo * 1.2}em` } : undefined}>
                <Rico texto={b.texto} />
              </p>
            )
          case 'lista':
            return (
              <ul key={i} className="contrato-doc__lista" style={b.recuo ? { marginLeft: `${b.recuo * 1.2}em` } : undefined}>
                {b.itens.map((x, j) => (
                  <li key={j} className={/^([IVX]+\.|\d+[.)ª]|[a-z]\))\s/.test(x) ? 'sem-marca' : ''}>
                    <Rico texto={x} />
                  </li>
                ))}
              </ul>
            )
          case 'quadro':
            return (
              <table key={i} className="contrato-doc__quadro">
                <tbody>
                  {b.titulo && (
                    <tr>
                      <th colSpan={b.numerado ? 3 : 2} className="cab">{b.titulo}</th>
                    </tr>
                  )}
                  {b.linhas.map((l, j) => (
                    <tr key={j}>
                      {b.numerado && <th className="n">{l.n}</th>}
                      <th className="r">{l.r}</th>
                      <td>{l.v ? <Rico texto={l.v} /> : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          case 'tabela':
            return (
              <table key={i} className="contrato-doc__tabela">
                <thead>
                  <tr>{b.colunas.map((c) => <th key={c}>{c}</th>)}</tr>
                </thead>
                <tbody>
                  {b.linhas.map((l, j) => (
                    <tr key={j}>{l.map((c, k) => <td key={k}>{c}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            )
          case 'assinaturas':
            return (
              <div key={i} className="contrato-doc__assinaturas">
                {b.partes.map((p, j) => (
                  <div key={j}>
                    <span className="linha" />
                    {p.nome && <strong>{p.nome}</strong>}
                    <small>{p.papel}</small>
                  </div>
                ))}
              </div>
            )
          case 'quebra':
            return <hr key={i} className="contrato-doc__quebra" />
        }
      })}
    </article>
  )
}
