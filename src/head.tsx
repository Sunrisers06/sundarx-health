import type { ReactNode } from 'react'
export const PageHead = ({ title, children }: { title: ReactNode; children?: ReactNode }) => <div className="pagehead"><h1>{title}</h1><div className="actions">{children}</div></div>
