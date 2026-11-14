import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { Panel } from './panel/Panel';
import { Stage } from './sahne/Stage';
import { Remote } from './kumanda/Remote';

const path = location.pathname.replace(/\/+$/, '');
const View = path === '/sahne' ? Stage : path === '/kumanda' ? Remote : Panel;
document.title = path === '/sahne' ? 'Sahne — Tören Yönetim' : path === '/kumanda' ? 'Kumanda — Tören Yönetim' : 'Panel — Tören Yönetim';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <View />
  </StrictMode>,
);
