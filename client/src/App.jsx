// App shell: toasts plus a tiny hash router choosing the page.
import { ToastProvider } from './ui.jsx';
import { useHash } from './router.js';
import Home from './pages/Home.jsx';
import JoinPage from './pages/JoinPage.jsx';
import TripPage from './Trip.jsx';

export default function App() {
  const hash = useHash();
  const [path, qs] = hash.slice(1).split('?');
  const parts = path.split('/').filter(Boolean);
  let page;
  if (parts[0] === 't' && parts[1])
    page = <TripPage key={parts[1]} id={parts[1]} query={new URLSearchParams(qs || '')} />;
  else if (parts[0] === 'join' && parts[1]) page = <JoinPage code={parts[1].toUpperCase()} />;
  else page = <Home />;
  return <ToastProvider>{page}</ToastProvider>;
}
