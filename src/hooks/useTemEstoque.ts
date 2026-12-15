import { useEffect, useState } from 'react'
import { temEstoque } from '../lib/estoque'

/** true quando este login usa o estoque (grupo do Saulo); null enquanto confere. */
export function useTemEstoque(): boolean | null {
  const [tem, setTem] = useState<boolean | null>(null)
  useEffect(() => {
    let vivo = true
    temEstoque().then((t) => vivo && setTem(t))
    return () => {
      vivo = false
    }
  }, [])
  return tem
}
