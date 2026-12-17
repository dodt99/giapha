import { createBrowserRouter } from 'react-router';
import { Layout } from './Layout';
import { AccountPage } from './pages/AccountPage';
import { AddRelativePage } from './pages/AddRelativePage';
import { AroundPage } from './pages/AroundPage';
import { GioPage } from './pages/GioPage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PeoplePage } from './pages/PeoplePage';
import { EditPersonPage, NewPersonPage } from './pages/PersonFormPages';
import { PersonPage } from './pages/PersonPage';
import { SettingsPage } from './pages/SettingsPage';
import { TreePage } from './pages/TreePage';
import { UsersPage } from './pages/UsersPage';

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'pha-do', element: <TreePage />, handle: { fullBleed: true } },
      { path: 'pha-do/:id', element: <AroundPage />, handle: { fullBleed: true } },
      { path: 'ngay-gio', element: <GioPage /> },
      { path: 'nguoi', element: <PeoplePage /> },
      { path: 'nguoi/moi', element: <NewPersonPage /> },
      { path: 'nguoi/:id', element: <PersonPage /> },
      { path: 'nguoi/:id/sua', element: <EditPersonPage /> },
      { path: 'nguoi/:id/them/:relation', element: <AddRelativePage /> },
      { path: 'cai-dat', element: <SettingsPage /> },
      { path: 'nguoi-dung', element: <UsersPage /> },
      { path: 'tai-khoan', element: <AccountPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
