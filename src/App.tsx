import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { SiteSettingsProvider } from './context/SiteSettingsContext';
import { HomePage } from './pages/HomePage';
import { VideoDetailPage } from './pages/VideoDetailPage';
import { AdminPage } from './pages/AdminPage';

export function App() {
  return (
    <SiteSettingsProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/video/:slug" element={<VideoDetailPage />} />
          <Route path="/admin" element={<AdminPage />} />
        </Routes>
      </BrowserRouter>
    </SiteSettingsProvider>
  );
}

export default App;
