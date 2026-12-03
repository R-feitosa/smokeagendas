import { useState } from 'react'
import { MarcaFumegante } from '../components/MarcaFumegante'
import { mensagemErroLogin, supabase } from '../lib/supabase'

const tracos = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
const IconeEmail = () => (
  <svg {...tracos}>
    <rect x="3" y="5" width="18" height="14" rx="2.5" />
    <path d="m4 7 8 6 8-6" />
  </svg>
)
const IconeCadeado = () => (
  <svg {...tracos}>
    <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
  </svg>
)

/** Tela de entrada (abre depois da abertura "obra"). */
export function Login({ erroInicial = null }: { erroInicial?: string | null }) {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [verSenha, setVerSenha] = useState(false)
  const [erro, setErro] = useState<string | null>(erroInicial)
  const [carregando, setCarregando] = useState(false)

  async function entrar(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    setCarregando(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha })
    setCarregando(false)
    if (error) setErro(mensagemErroLogin(error))
  }

  return (
    <div className="entrar">
      <div className="entrar__marca">
        <MarcaFumegante />
      </div>
      <form className="entrar__cartao" onSubmit={entrar}>
        <h1>Bem-vindo</h1>
        <p>Entre com a conta do escritório para acessar a agenda.</p>
        <label className="entrar__campo">
          E-MAIL
          <span className="entrar__input">
            <IconeEmail />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              inputMode="email"
              placeholder="seu@email.com.br"
              required
            />
          </span>
        </label>
        <label className="entrar__campo">
          SENHA
          <span className="entrar__input">
            <IconeCadeado />
            <input
              type={verSenha ? 'text' : 'password'}
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              autoComplete="current-password"
              placeholder="Sua senha"
              required
            />
            <button
              type="button"
              className="entrar__olho"
              aria-pressed={verSenha}
              aria-label={verSenha ? 'Esconder a senha' : 'Mostrar a senha'}
              onClick={() => setVerSenha((v) => !v)}
            >
              {verSenha ? 'Esconder' : 'Mostrar'}
            </button>
          </span>
        </label>
        {erro && (
          <p className="entrar__erro" role="alert">
            {erro}
          </p>
        )}
        <button className="btn entrar__botao" disabled={carregando}>
          {carregando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
      <p className="entrar__rodape">Feitosa Participações Imobiliárias · Agenda</p>
    </div>
  )
}
