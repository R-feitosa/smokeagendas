/**
 * Ícones de traço do app (mesmo desenho dos da barra e da Visão geral: 24×24, traço 1,8,
 * cor do texto ao redor). Substituem emojis na interface — emoji muda de aparência em cada
 * aparelho e destoa dos ícones da marca.
 */
type Props = { tamanho?: number }

const base = (t: number) => ({
  width: t,
  height: t,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  className: 'icone',
})

export const IconeCamera = ({ tamanho = 20 }: Props) => (
  <svg {...base(tamanho)}>
    <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.7l1.3-2h5l1.3 2h1.7A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z" />
    <circle cx="12" cy="12.5" r="3.5" />
  </svg>
)

export const IconeGaleria = ({ tamanho = 20 }: Props) => (
  <svg {...base(tamanho)}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
    <circle cx="9" cy="9.5" r="1.6" />
    <path d="m20.5 15.5-4.5-4.5-8.5 8.5" />
  </svg>
)

export const IconeLapis = ({ tamanho = 18 }: Props) => (
  <svg {...base(tamanho)}>
    <path d="M14.5 5.5l4 4M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5z" />
  </svg>
)

export const IconeLixeira = ({ tamanho = 18 }: Props) => (
  <svg {...base(tamanho)}>
    <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10 11v5M14 11v5" />
  </svg>
)

export const IconeFerramenta = ({ tamanho = 18 }: Props) => (
  <svg {...base(tamanho)}>
    <path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3l7.5-7.5Z" />
    <path d="M14.5 6.5 17 4l3 3-2.5 2.5" />
  </svg>
)

export const IconePrancheta = ({ tamanho = 18 }: Props) => (
  <svg {...base(tamanho)}>
    <rect x="5" y="4" width="14" height="17" rx="2.5" />
    <path d="M9 4V3h6v1M8.5 10.5l1.5 1.5 3-3M8.5 16h7" />
  </svg>
)

export const IconeDocumento = ({ tamanho = 18 }: Props) => (
  <svg {...base(tamanho)}>
    <path d="M7 3.5h7l4.5 4.5v12.5H7z" />
    <path d="M14 3.5V8h4.5M9.5 12.5h6M9.5 16h6" />
  </svg>
)

export const IconePredio = ({ tamanho = 16 }: Props) => (
  <svg {...base(tamanho)}>
    <path d="M4.5 20.5V6l7.5-2.5L19.5 6v14.5M3 20.5h18M10 20.5v-3.5h4v3.5" />
    <path d="M8.5 9h.01M12 9h.01M15.5 9h.01M8.5 12.5h.01M12 12.5h.01M15.5 12.5h.01" strokeWidth={2.4} />
  </svg>
)

export const IconePessoa = ({ tamanho = 16 }: Props) => (
  <svg {...base(tamanho)}>
    <circle cx="12" cy="8" r="3.6" />
    <path d="M4.8 20.2c.7-3.9 3.5-6.2 7.2-6.2s6.5 2.3 7.2 6.2" />
  </svg>
)

export const IconeMoeda = ({ tamanho = 16 }: Props) => (
  <svg {...base(tamanho)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M14.8 9.2c-.5-.9-1.5-1.4-2.8-1.4-1.6 0-2.8.8-2.8 2s1.1 1.7 2.8 2.1 2.8 1 2.8 2.2-1.2 2-2.8 2c-1.3 0-2.4-.5-2.9-1.5M12 6.3v1.5M12 16.7v1.5" />
  </svg>
)

export const IconeArquivo = ({ tamanho = 16 }: Props) => (
  <svg {...base(tamanho)}>
    <rect x="3.5" y="4.5" width="17" height="4.5" rx="1.5" />
    <path d="M5 9v9.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V9M10 13h4" />
  </svg>
)

export const IconeBaixar = ({ tamanho = 18 }: Props) => (
  <svg {...base(tamanho)}>
    <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" />
  </svg>
)

export const IconeSino = ({ tamanho = 14 }: Props) => (
  <svg {...base(tamanho)}>
    <path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2H5zM10 20.5a2.2 2.2 0 0 0 4 0" />
  </svg>
)

export const IconeMais = ({ tamanho = 16 }: Props) => (
  <svg {...base(tamanho)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)

export const IconeCheck = ({ tamanho = 18 }: Props) => (
  <svg {...base(tamanho)}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
)
