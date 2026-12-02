import { App as AntApp, ConfigProvider, Result, Spin } from 'antd';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router';
import AppHeader from './components/AppHeader';
import Home from './components/Home';
import { ROUTES } from './constants/routes';
import { appTheme } from './theme';

// Méně používané stránky se načítají až při návštěvě (menší úvodní bundle).
const CreateLineup = lazy(() => import('./components/CreateLineup'));
const CreateFormation = lazy(() => import('./components/CreateFormation'));
const MatchBrowser = lazy(() => import('./components/MatchBrowser'));
const MatchGame = lazy(() => import('./components/MatchGame'));
const CareerPath = lazy(() => import('./components/CareerPath'));
const HigherLower = lazy(() => import('./components/HigherLower'));
const ClubGrid = lazy(() => import('./components/ClubGrid'));
const QuickQuiz = lazy(() => import('./components/QuickQuiz'));
const Party = lazy(() => import('./components/Party'));
const PartyRoom = lazy(() => import('./components/party/PartyRoom'));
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
    <ConfigProvider theme={appTheme} wave={{ disabled: true }}>
      <AntApp>
        <BrowserRouter>
          <AppHeader />
          <main className='page'>
            <Suspense fallback={<Spin size='large' className='page-spinner' />}>
              <Routes>
                <Route path={ROUTES.INDEX} element={<Home />} />
                <Route path={ROUTES.CREATE_LINEUP} element={<CreateLineup />} />
                <Route path={ROUTES.MATCHES} element={<MatchBrowser />} />
                <Route path={ROUTES.MATCH} element={<MatchGame />} />
                <Route path={ROUTES.CAREER} element={<CareerPath />} />
                <Route path={ROUTES.HIGHER_LOWER} element={<HigherLower />} />
                <Route path={ROUTES.GRID} element={<ClubGrid />} />
                <Route path={ROUTES.QUICK_QUIZ} element={<QuickQuiz />} />
                <Route path={ROUTES.PARTY} element={<Party />} />
                <Route path={ROUTES.PARTY_ROOM} element={<PartyRoom />} />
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
