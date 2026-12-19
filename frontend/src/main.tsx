import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// 글꼴은 모두 SIL Open Font License (상업적 사용 가능), 직접 번들해서 외부 CDN 없이 쓴다
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import '@fontsource/bebas-neue/400.css'
import '@fontsource/courier-prime/400.css'
import '@fontsource/courier-prime/700.css'
import './fonts.css'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
