const BASE = '/api';

function authHeader() {
  const creds = sessionStorage.getItem('adminCreds');
  return creds ? { Authorization: `Basic ${creds}` } : {};
}

async function handle(res) {
  if (!res.ok) {
    let message = `Fehler ${res.status}`;
    try {
      const data = await res.json();
      message = data.error || message;
    } catch {}
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }
  if (res.status === 204) return null;
  return res.json();
}

const jsonRequest = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body ?? {}),
});

function adminJson(method, path, body) {
  const req = jsonRequest(method, body);
  return fetch(`${BASE}/admin${path}`, { ...req, headers: { ...req.headers, ...authHeader() } }).then(handle);
}

export const api = {
  // Konten (nur wenn der Server sie eingeschaltet hat, siehe getHealth().accounts)
  getHealth: () => fetch(`${BASE}/health`).then(handle),
  auth: {
    me: () => fetch(`${BASE}/auth/me`).then(handle),
    register: (data) => fetch(`${BASE}/auth/register`, jsonRequest('POST', data)).then(handle),
    requestLogin: (email) => fetch(`${BASE}/auth/login/request`, jsonRequest('POST', { email })).then(handle),
    verify: (code, remember) => fetch(`${BASE}/auth/login/verify`, jsonRequest('POST', { code, remember })).then(handle),
    logout: () => fetch(`${BASE}/auth/logout`, jsonRequest('POST', {})).then(handle),
    logoutAll: () => fetch(`${BASE}/auth/logout-all`, jsonRequest('POST', {})).then(handle),
    exportData: () => fetch(`${BASE}/auth/me/export`).then(handle),
    unlinkLinkedin: () => fetch(`${BASE}/auth/linkedin`, { method: 'DELETE' }).then(handle),
    deleteAccount: () => fetch(`${BASE}/auth/me`, { method: 'DELETE' }).then(handle),
    getData: (kind) => fetch(`${BASE}/me/data/${kind}`).then(handle),
    // Der Server erwartet { data: … } (server/src/routes/userData.js)
    attendance: () => fetch(`${BASE}/me/attendance`).then(handle),
    setAttendance: (eventId, body) => fetch(`${BASE}/me/attendance/${eventId}`, jsonRequest('PUT', body)).then(handle),
    removeAttendance: (eventId) => fetch(`${BASE}/me/attendance/${eventId}`, { method: 'DELETE' }).then(handle),
    stats: () => fetch(`${BASE}/me/stats`).then(handle),
    // Sichtbarkeit, öffentliches Profil, Wer ist dabei, Melden, Blockieren (Spec 2026-12-14-sichtbarkeit)
    visibility: () => fetch(`${BASE}/me/visibility`).then(handle),
    setVisibility: (flags) => fetch(`${BASE}/me/visibility`, jsonRequest('PUT', flags)).then(handle),
    visibilityAsked: () => fetch(`${BASE}/me/visibility/asked`, jsonRequest('POST', {})).then(handle),
    savePublicProfile: (data) => fetch(`${BASE}/me/public-profile`, jsonRequest('PUT', data)).then(handle),
    deletePublicProfile: () => fetch(`${BASE}/me/public-profile`, { method: 'DELETE' }).then(handle),
    publicProfile: (publicId) => fetch(`${BASE}/me/profiles/${encodeURIComponent(publicId)}`).then(handle),
    attendees: (eventId) => fetch(`${BASE}/me/events/${eventId}/attendees`).then(handle),
    confirmAttendee: (eventId, publicId) => fetch(`${BASE}/me/events/${eventId}/attendees/${encodeURIComponent(publicId)}/confirm`, jsonRequest('POST', {})).then(handle),
    report: (kind, id, reason) => fetch(`${BASE}/me/reports`, jsonRequest('POST', { kind, id, reason })).then(handle),
    connections: () => fetch(`${BASE}/me/connections`).then(handle),
    connect: (publicId) => fetch(`${BASE}/me/connections/${encodeURIComponent(publicId)}`, jsonRequest('POST', {})).then(handle),
    acceptConnection: (publicId) => fetch(`${BASE}/me/connections/${encodeURIComponent(publicId)}/accept`, jsonRequest('POST', {})).then(handle),
    declineConnection: (publicId) => fetch(`${BASE}/me/connections/${encodeURIComponent(publicId)}/decline`, jsonRequest('POST', {})).then(handle),
    removeConnection: (publicId) => fetch(`${BASE}/me/connections/${encodeURIComponent(publicId)}`, { method: 'DELETE' }).then(handle),
    setConnectionNote: (publicId, note) => fetch(`${BASE}/me/connections/${encodeURIComponent(publicId)}/note`, jsonRequest('PUT', { note })).then(handle),
    suggestions: () => fetch(`${BASE}/me/suggestions`).then(handle),
    setLinkedin: (url) => fetch(`${BASE}/me/linkedin`, jsonRequest('PUT', { url })).then(handle),
    setDiscoverable: (on) => fetch(`${BASE}/me/discoverable`, jsonRequest('PUT', { on })).then(handle),
    matchContacts: (hashes) => fetch(`${BASE}/me/import/match`, jsonRequest('POST', { hashes })).then(handle),
    setReachable: (on) => fetch(`${BASE}/me/reachable`, jsonRequest('PUT', { on })).then(handle),
    profilePaths: (publicId) => fetch(`${BASE}/me/profiles/${encodeURIComponent(publicId)}/paths`).then(handle),
    introRequests: () => fetch(`${BASE}/me/introduction-requests`).then(handle),
    requestIntro: (introducer, target, reason, note) => fetch(`${BASE}/me/introduction-requests`, jsonRequest('POST', { introducer, target, reason, note })).then(handle),
    answerIntroRequest: (id, accept) => fetch(`${BASE}/me/introduction-requests/${id}/${accept ? 'accept' : 'decline'}`, jsonRequest('POST', {})).then(handle),
    introductions: () => fetch(`${BASE}/me/introductions`).then(handle),
    introduce: (a, b, reason, note) => fetch(`${BASE}/me/introductions`, jsonRequest('POST', { a, b, reason, note })).then(handle),
    answerIntroduction: (id, accept) => fetch(`${BASE}/me/introductions/${id}/${accept ? 'accept' : 'decline'}`, jsonRequest('POST', {})).then(handle),
    memberInvites: () => fetch(`${BASE}/me/member-invites`).then(handle),
    createMemberInvite: () => fetch(`${BASE}/me/member-invites`, jsonRequest('POST', {})).then(handle),
    revokeMemberInvite: (id) => fetch(`${BASE}/me/member-invites/${id}`, { method: 'DELETE' }).then(handle),
    invites: () => fetch(`${BASE}/me/invites`).then(handle),
    createInvite: (mode, note) => fetch(`${BASE}/me/invites`, jsonRequest('POST', { mode, note })).then(handle),
    endInvite: (id) => fetch(`${BASE}/me/invites/${id}`, { method: 'DELETE' }).then(handle),
    invitePreview: (token) => fetch(`${BASE}/me/invites/${encodeURIComponent(token)}`).then(handle),
    redeemInvite: (token, note) => fetch(`${BASE}/me/invites/${encodeURIComponent(token)}/redeem`, jsonRequest('POST', note === undefined ? {} : { note })).then(handle),
    projects: (params = {}) => fetch(`${BASE}/me/projects?${new URLSearchParams(Object.entries(params).filter(([, v]) => v))}`).then(handle),
    createProject: (data) => fetch(`${BASE}/me/projects`, jsonRequest('POST', data)).then(handle),
    project: (id) => fetch(`${BASE}/me/projects/${id}`).then(handle),
    projectAction: (id, action) => fetch(`${BASE}/me/projects/${id}/${action}`, jsonRequest('POST', {})).then(handle),
    projectMember: (id, publicId, action) => fetch(`${BASE}/me/projects/${id}/members/${encodeURIComponent(publicId)}/${action}`, jsonRequest('POST', {})).then(handle),
    recommend: (id, recipient, text) => fetch(`${BASE}/me/projects/${id}/recommendations`, jsonRequest('POST', { recipient, text })).then(handle),
    recommendations: () => fetch(`${BASE}/me/recommendations`).then(handle),
    respondRecommendation: (id, action) => fetch(`${BASE}/me/recommendations/${id}/${action}`, jsonRequest('POST', {})).then(handle),
    withdrawRecommendation: (id) => fetch(`${BASE}/me/recommendations/${id}`, { method: 'DELETE' }).then(handle),
    resources: () => fetch(`${BASE}/me/resources`).then(handle),
    resourceTeasers: () => fetch(`${BASE}/resources`).then(handle),
    unlockResource: (id) => fetch(`${BASE}/me/resources/${encodeURIComponent(id)}/unlock`, jsonRequest('POST', {})).then(handle),
    resourceLink: (id) => fetch(`${BASE}/me/resources/${encodeURIComponent(id)}/content`).then(handle),
    signals: () => fetch(`${BASE}/me/signals`).then(handle),
    leaderboard: (scope, period) => fetch(`${BASE}/me/leaderboard?scope=${scope}&period=${period}`).then(handle),
    blocks: () => fetch(`${BASE}/me/blocks`).then(handle),
    block: (publicId) => fetch(`${BASE}/me/blocks/${encodeURIComponent(publicId)}`, jsonRequest('PUT', {})).then(handle),
    unblock: (publicId) => fetch(`${BASE}/me/blocks/${encodeURIComponent(publicId)}`, { method: 'DELETE' }).then(handle),
    removeData: (kind) => fetch(`${BASE}/me/data/${kind}`, { method: 'DELETE' }).then(handle),
    putData: (kind, data) => fetch(`${BASE}/me/data/${kind}`, jsonRequest('PUT', { data })).then(handle),
  },

  getCategories: () => fetch(`${BASE}/events/categories`).then(handle),
  getFormats: () => fetch(`${BASE}/events/formats`).then(handle),
  getTags: () => fetch(`${BASE}/events/tags`).then(handle),
  getEvents: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
    return fetch(`${BASE}/events?${qs.toString()}`).then(handle);
  },
  getRecentEvents: (params = {}) => {
    const qs = new URLSearchParams(Object.entries({ days: 14, ...params }).filter(([, v]) => v));
    return fetch(`${BASE}/events/recent?${qs.toString()}`).then(handle);
  },
  submitEvent: (data) =>
    fetch(`${BASE}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }).then(handle),
  extractFromLink: (url) =>
    fetch(`${BASE}/events/extract-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    }).then(handle),
  extractFromImage: (file) => {
    const formData = new FormData();
    formData.append('image', file);
    return fetch(`${BASE}/events/extract-image`, { method: 'POST', body: formData }).then(handle);
  },

  // Jobs & Praktika
  getJobsMeta: () => fetch(`${BASE}/jobs/meta`).then(handle),
  getJobs: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
    return fetch(`${BASE}/jobs?${qs.toString()}`).then(handle);
  },
  getJobsTeaser: () => fetch(`${BASE}/jobs/teaser`).then(handle),
  getJob: (id) => fetch(`${BASE}/jobs/${id}`).then(handle),
  submitJob: (data) =>
    fetch(`${BASE}/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }).then(handle),
  extractJobFromLink: (url) =>
    fetch(`${BASE}/jobs/extract-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    }).then(handle),

  admin: {
    login: (user, pass) => {
      const creds = btoa(`${user}:${pass}`);
      return fetch(`${BASE}/admin/events?status=pending`, {
        headers: { Authorization: `Basic ${creds}` },
      }).then(async (res) => {
        // Antwort vollständig lesen: Admin-Antworten sind "no-store" und bleiben sonst als offene Anfrage hängen
        await res.arrayBuffer();
        if (!res.ok) throw new Error('Login fehlgeschlagen');
        sessionStorage.setItem('adminCreds', creds);
        return true;
      });
    },
    logout: () => sessionStorage.removeItem('adminCreds'),
    isLoggedIn: () => !!sessionStorage.getItem('adminCreds'),

    getEvents: (status, onlyDuplicates = false) =>
      fetch(`${BASE}/admin/events?status=${status}${onlyDuplicates ? '&duplicates=1' : ''}`, {
        headers: authHeader(),
      }).then(handle),
    approve: (id) =>
      fetch(`${BASE}/admin/events/${id}/approve`, { method: 'POST', headers: authHeader() }).then(handle),
    reject: (id) =>
      fetch(`${BASE}/admin/events/${id}/reject`, { method: 'POST', headers: authHeader() }).then(handle),
    deleteEvent: (id) =>
      fetch(`${BASE}/admin/events/${id}`, { method: 'DELETE', headers: authHeader() }).then(handle),
    mergeEvent: (id) =>
      fetch(`${BASE}/admin/events/${id}/merge`, { method: 'POST', headers: authHeader() }).then(handle),
    notDuplicate: (id) =>
      fetch(`${BASE}/admin/events/${id}/not-duplicate`, { method: 'POST', headers: authHeader() }).then(handle),
    bulkAction: (ids, action) =>
      fetch(`${BASE}/admin/events/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader() },
        body: JSON.stringify({ ids, action }),
      }).then(handle),

    getJobs: (status) => fetch(`${BASE}/admin/jobs?status=${status}`, { headers: authHeader() }).then(handle),
    updateJob: (id, data) =>
      fetch(`${BASE}/admin/jobs/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeader() },
        body: JSON.stringify(data),
      }).then(handle),
    bulkJobAction: (ids, action) =>
      fetch(`${BASE}/admin/jobs/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader() },
        body: JSON.stringify({ ids, action }),
      }).then(handle),

    getCompanies: () => fetch(`${BASE}/admin/companies`, { headers: authHeader() }).then(handle),
    createCompany: (data) =>
      fetch(`${BASE}/admin/companies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader() },
        body: JSON.stringify(data),
      }).then(handle),
    updateCompany: (id, data) =>
      fetch(`${BASE}/admin/companies/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeader() },
        body: JSON.stringify(data),
      }).then(handle),
    deleteCompany: (id) =>
      fetch(`${BASE}/admin/companies/${id}`, { method: 'DELETE', headers: authHeader() }).then(handle),

    // query: z. B. "days=7", "range=12m" oder "from=2026-01-01&to=2026-01-31"
    getStats: (query) => fetch(`${BASE}/admin/stats?${query}`, { headers: authHeader() }).then(handle),
    getStatsCsv: async (query) => {
      const res = await fetch(`${BASE}/admin/stats.csv?${query}`, { headers: authHeader() });
      if (!res.ok) await handle(res);
      return res.blob();
    },

    // Zugangscodes und Konten (JSON-Inhalt auch bei leeren POSTs, sonst lehnt der Server ab)
    getAccessCodes: () => fetch(`${BASE}/admin/access/codes`, { headers: authHeader() }).then(handle),
    createAccessCode: (data) => adminJson('POST', '/access/codes', data),
    revokeAccessCode: (id) => adminJson('POST', `/access/codes/${id}/revoke`, {}),
    getAccounts: () => fetch(`${BASE}/admin/access/users`, { headers: authHeader() }).then(handle),
    disableAccount: (id) => adminJson('POST', `/access/users/${id}/disable`, {}),
    enableAccount: (id) => adminJson('POST', `/access/users/${id}/enable`, {}),
    setInviteQuota: (id, quota) => adminJson('PUT', `/access/users/${id}/invite-quota`, { quota }),
    revokeOpenInvites: (id) => adminJson('POST', `/access/users/${id}/invites/revoke`, {}),
    deleteAccount: (id) => fetch(`${BASE}/admin/access/users/${id}`, { method: 'DELETE', headers: authHeader() }).then(handle),
    getResourceStats: () => fetch(`${BASE}/admin/resources`, { headers: authHeader() }).then(handle),
    getReports: () => fetch(`${BASE}/admin/reports`, { headers: authHeader() }).then(handle),
    handleReport: (id) => adminJson('POST', `/reports/${id}/handle`, {}),
    hideProfile: (publicId) => adminJson('POST', `/profiles/${publicId}/hide`, {}),
    hideProject: (id) => adminJson('POST', `/projects/${id}/hide`, {}),
    unhideProject: (id) => adminJson('POST', `/projects/${id}/unhide`, {}),
    unhideProfile: (publicId) => adminJson('POST', `/profiles/${publicId}/unhide`, {}),
    getAccessAlerts: () => fetch(`${BASE}/admin/access/alerts`, { headers: authHeader() }).then(handle),
    getAccessLog: () => fetch(`${BASE}/admin/access/log`, { headers: authHeader() }).then(handle),

    getSources: () => fetch(`${BASE}/admin/sources`, { headers: authHeader() }).then(handle),
    createSource: (data) =>
      fetch(`${BASE}/admin/sources`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader() },
        body: JSON.stringify(data),
      }).then(handle),
    updateSource: (id, data) =>
      fetch(`${BASE}/admin/sources/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeader() },
        body: JSON.stringify(data),
      }).then(handle),
    deleteSource: (id) =>
      fetch(`${BASE}/admin/sources/${id}`, { method: 'DELETE', headers: authHeader() }).then(handle),
    runSource: (id) =>
      fetch(`${BASE}/admin/sources/${id}/run`, { method: 'POST', headers: authHeader() }).then(handle),
    runAllSources: () =>
      fetch(`${BASE}/admin/sources/run-all`, { method: 'POST', headers: authHeader() }).then(handle),
  },
};
