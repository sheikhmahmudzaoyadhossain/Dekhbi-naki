import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { SiteSettingsProvider } from './context/SiteSettingsContext';
import { HomePage } from './pages/HomePage';
import { VideoListPage } from './pages/VideoListPage';
import { VideoDetailPage } from './pages/VideoDetailPage';
import { AdminPage } from './pages/AdminPage';

export function App() {
  return (
    <SiteSettingsProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/videos" element={<VideoListPage mode="all" />} />
          <Route path="/trending" element={<VideoListPage mode="trending" />} />
          <Route path="/latest" element={<VideoListPage mode="latest" />} />
          <Route path="/most-viewed" element={<VideoListPage mode="most_viewed" />} />
          <Route path="/fresh" element={<VideoListPage mode="fresh" />} />
          <Route path="/video/:slug" element={<VideoDetailPage />} />
          <Route path="/admin" element={<AdminPage />} />
        </Routes>
      </BrowserRouter>
    </SiteSettingsProvider>
  );
}

export default App;
