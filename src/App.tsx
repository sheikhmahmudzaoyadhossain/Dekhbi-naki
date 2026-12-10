import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { SiteSettingsProvider } from './context/SiteSettingsContext';
import { R2SyncProvider } from './context/R2SyncContext';
import { ConfirmProvider } from './context/ConfirmContext';
import { AuthProvider } from './context/AuthContext';
import { HomePage } from './pages/HomePage';
import { VideoListPage } from './pages/VideoListPage';
import { VideoDetailPage } from './pages/VideoDetailPage';
import { AdminPage } from './pages/AdminPage';
import { GlobalAds } from './components/GlobalAds';

export function App() {
  return (
    <AuthProvider>
      <SiteSettingsProvider>
        <R2SyncProvider>
          <ConfirmProvider>
            <BrowserRouter>
              <GlobalAds />
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/videos" element={<VideoListPage mode="all" />} />
                <Route path="/trending" element={<VideoListPage mode="trending" />} />
                <Route path="/latest" element={<VideoListPage mode="latest" />} />
                <Route path="/most-viewed" element={<VideoListPage mode="most_viewed" />} />
                <Route path="/fresh" element={<VideoListPage mode="fresh" />} />
                <Route path="/v/:id" element={<VideoDetailPage />} />
                <Route path="/video/:slug" element={<VideoDetailPage />} />
                <Route path="/admin" element={<AdminPage />} />
              </Routes>
            </BrowserRouter>
          </ConfirmProvider>
        </R2SyncProvider>
      </SiteSettingsProvider>
    </AuthProvider>
  );
}

export default App;
