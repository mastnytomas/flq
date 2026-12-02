import { Link, NavLink } from 'react-router';
import { ROUTES } from '../constants/routes';

const NAV = [
  { to: ROUTES.PARTY, label: 'S přáteli' },
  { to: ROUTES.QUICK_QUIZ, label: 'Kvíz' },
  { to: ROUTES.MATCHES, label: 'Zápasy' },
  { to: ROUTES.CAREER, label: 'Kariéra' },
  { to: ROUTES.GRID, label: 'Mřížka' },
  { to: ROUTES.HIGHER_LOWER, label: 'Vyšší/nižší' },
];

/** Horní lišta: logo a hlavní navigace mezi herními módy. */
const AppHeader = () => (
  <header className='app-header'>
    <div className='app-header-inner'>
      <Link to={ROUTES.INDEX} className='brand' aria-label='FLQ – úvod'>
        <span className='brand-mark' aria-hidden='true'>
          FLQ
        </span>
        <span className='brand-name'>Football Lineup Quizzer</span>
      </Link>
      <nav aria-label='Herní módy'>
        <ul className='nav-list'>
          {NAV.map(({ to, label }) => (
            <li key={to}>
              <NavLink to={to} className='nav-link'>
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  </header>
);

export default AppHeader;
