export const GROUPS = [
  ['main', ''],
  ['content', 'Content'],
  ['customers', 'Customers'],
  ['settings', 'Settings'],
  ['you', 'You'],
];

export const PAGES = [
  { id: 'dashboard', title: 'Dashboard', icon: 'home', group: 'main', load: () => import('../pages/dashboard.js') },
  { id: 'entries', title: 'Entries', icon: 'list', group: 'content', feature: 'entries', load: () => import('../pages/entries.js') },
  { id: 'edit', title: 'Edit', hidden: true, parent: 'entries', feature: 'entries', load: () => import('../pages/editor.js') },
  { id: 'pages', title: 'Page text', icon: 'file', group: 'content', feature: 'pages', load: () => import('../pages/page-text.js') },
  { id: 'photo', title: 'Photo prep', icon: 'camera', group: 'content', feature: 'photoPrep', load: () => import('../pages/photo-prep.js') },
  { id: 'media', title: 'Media', icon: 'image', group: 'content', feature: 'media', load: () => import('../pages/media.js') },
  { id: 'inbox', title: 'Inbox', icon: 'inbox', group: 'customers', feature: 'inbox', soft: true, load: () => import('../pages/inbox.js') },
  { id: 'insights', title: 'Insights', icon: 'chart', group: 'customers', feature: 'insights', load: () => import('../pages/insights.js') },
  { id: 'settings', title: 'Site settings', icon: 'settings', group: 'settings', roles: ['owner'], load: () => import('../pages/site-settings.js') },
  { id: 'site', title: 'Site info', icon: 'info', group: 'settings', feature: 'site', roles: ['owner'], load: () => import('../pages/site-info.js') },
  { id: 'seo', title: 'Search and sharing', icon: 'globe', group: 'settings', feature: 'seo', roles: ['owner'], load: () => import('../pages/seo.js') },
  { id: 'project', title: 'Project settings', icon: 'briefcase', group: 'settings', roles: ['owner'], load: () => import('../pages/project-settings.js') },
  { id: 'team', title: 'Team', icon: 'users', group: 'settings', feature: 'team', roles: ['owner'], load: () => import('../pages/team.js') },
  { id: 'history', title: 'History', icon: 'undo', group: 'settings', feature: 'history', roles: ['owner'], load: () => import('../pages/history.js') },
  { id: 'plan', title: 'Plan and help', icon: 'help', group: 'settings', load: () => import('../pages/plan.js') },
  { id: 'appearance', title: 'Appearance', icon: 'palette', group: 'you', load: () => import('../pages/appearance.js') },
  { id: 'super', title: 'Super admin', icon: 'shield', group: 'you', roles: ['super'], load: () => import('../pages/super.js') },
  { id: 'menu', title: 'Menu', hidden: true, load: () => import('../pages/menu.js') },
];

export const TABS = [
  { id: 'dashboard', title: 'Dashboard', icon: 'home' },
  { id: 'entries', title: 'Entries', icon: 'list' },
  { id: 'inbox', title: 'Inbox', icon: 'inbox' },
  { id: 'menu', title: 'Menu', icon: 'menu' },
];

export const pageById = (id) => PAGES.find((p) => p.id === id);
