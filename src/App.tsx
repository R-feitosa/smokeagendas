import { useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AberturaObra } from './components/AberturaObra'
import { Layout } from './components/Layout'
import { MarcaFumegante } from './components/MarcaFumegante'
import { useSession } from './hooks/useSession'
import { Ajustes } from './pages/Ajustes'
import { Apartamentos } from './pages/Apartamentos'
import { Gravar } from './pages/Gravar'
import { Hoje } from './pages/Hoje'
import { Login } from './pages/Login'
import { Calendario } from './pages/Calendario'
import { Estoque } from './pages/Estoque'
import { Vistoria } from './pages/Vistoria'
import { Vistorias } from './pages/Vistorias'
import { VistoriaNova } from './pages/VistoriaNova'
import { ContratoDetalhe } from './pages/contratos/ContratoDetalhe'
import { ContratoEditar } from './pages/contratos/ContratoEditar'
import { ContratoNovo } from './pages/contratos/ContratoNovo'
import { Contratos } from './pages/contratos/Contratos'
import { OsDetalhe } from './pages/os/OsDetalhe'
import { OsLista } from './pages/os/OsLista'
import { OsNova } from './pages/os/OsNova'
import { configurado, servidor } from './lib/supabase'

export default function App() {
  const { session, carregando, erroEntrada } = useSession()
  // abertura "obra" (logo se construindo) antes do login; quem já está logado entra direto
  const [aberturaFeita, setAberturaFeita] = useState(false)

  if (!configurado)
    return (
      <div className="login">
        <MarcaFumegante />
        <p className="aviso">
          Este endereço foi publicado sem a configuração correta do servidor (confira <code>VITE_SUPABASE_URL</code> e{' '}
          <code>VITE_SUPABASE_ANON_KEY</code>). Cadastre as variáveis na Vercel e faça um novo deploy.
        </p>
        <p className="sub">
          Endereço recebido: <code>{servidor.slice(0, 120)}</code>
        </p>
      </div>
    )

  // conferindo a sessão (instantâneo, ou a entrada automática): só o fundo da obra, sem piscar
  if (carregando)
    return (
      <div className="obra" aria-busy="true">
        <div className="obra__planta" aria-hidden="true" />
      </div>
    )
  if (!session && !aberturaFeita) return <AberturaObra pronto onFim={() => setAberturaFeita(true)} />
  if (!session) return <Login erroInicial={erroEntrada} />

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Hoje />} />
        <Route path="calendario" element={<Calendario />} />
        <Route path="semana" element={<Navigate to="/calendario" replace />} />
        <Route path="gravar" element={<Gravar />} />
        <Route path="novo" element={<Navigate to="/gravar" replace />} />
        <Route path="apartamentos" element={<Apartamentos />} />
        <Route path="contratos" element={<Contratos />} />
        <Route path="estoque" element={<Estoque />} />
        <Route path="contratos/novo" element={<ContratoNovo />} />
        <Route path="contratos/:id" element={<ContratoDetalhe />} />
        <Route path="contratos/:id/editar" element={<ContratoEditar />} />
        <Route path="vistorias" element={<Vistorias />} />
        <Route path="vistorias/nova" element={<VistoriaNova />} />
        <Route path="vistorias/:id" element={<Vistoria />} />
        <Route path="os" element={<OsLista />} />
        <Route path="os/nova" element={<OsNova />} />
        <Route path="os/:id" element={<OsDetalhe />} />
        <Route path="ajustes" element={<Ajustes />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
