import { App as AntApp, ConfigProvider, Result, Spin, theme } from 'antd';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router';
import Home from './components/Home';
import { ROUTES } from './constants/routes';

// Méně používané stránky se načítají až při návštěvě (menší úvodní bundle).
const CreateLineup = lazy(() => import('./components/CreateLineup'));
const CreateFormation = lazy(() => import('./components/CreateFormation'));
const MatchBrowser = lazy(() => import('./components/MatchBrowser'));
const MatchGame = lazy(() => import('./components/MatchGame'));
const FieldComponent = lazy(() => import('./components/FieldComponent'));

const NotFound = () => (
  <Result
    status='404'
    title='Stránka nenalezena'
    extra={<Link to={ROUTES.INDEX}>Zpět na úvod</Link>}
  />
);

function App() {
  return (
    <ConfigProvider
      theme={{
        algorithm: theme.darkAlgorithm,
        token: { colorPrimary: '#22c55e', borderRadius: 8 },
      }}
    >
      <AntApp>
        <BrowserRouter>
          <main className='page'>
            <Suspense fallback={<Spin size='large' className='page-spinner' />}>
              <Routes>
                <Route path={ROUTES.INDEX} element={<Home />} />
                <Route path={ROUTES.CREATE_LINEUP} element={<CreateLineup />} />
                <Route path={ROUTES.MATCHES} element={<MatchBrowser />} />
                <Route path={ROUTES.MATCH} element={<MatchGame />} />
                {/* Stará adresa importu sestav vede na nové procházení zápasů. */}
                <Route path='/import-lineups' element={<Navigate to={ROUTES.MATCHES} replace />} />
                <Route path={ROUTES.CREATE_FORMATION} element={<CreateFormation />} />
                <Route path={ROUTES.GUESS_ID} element={<FieldComponent />} />
                <Route path='*' element={<NotFound />} />
              </Routes>
            </Suspense>
          </main>
        </BrowserRouter>
      </AntApp>
    </ConfigProvider>
  );
}

export default App;
