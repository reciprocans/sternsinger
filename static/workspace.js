// Screen components. The overview derives its state from the active action only.
const byId = (id) => document.getElementById(id);
const svg = (name) =>
  `<svg class="icon" aria-hidden="true" focusable="false"><use href="/static/icons.svg#${name}"></use></svg>`;
const tool = (icon, title, action, kind = '') =>
  `<button type="button" class="btn-icon ${kind}" aria-label="${title}" title="${title}" onclick="${action}">${svg(icon)}</button>`;
const fullName = (p) => [p.vorname, p.nachname].filter(Boolean).map(escapeHtml).join(' ');
const missingRoles = (g) => ROWS.filter((row) => row !== 'Sternhüter' && !validGroupSlotPerson(g, row));
function previewNames(rows) {
  const names = rows
    .slice(0, 3)
    .map((p) =>
      [p.vorname, p.nachname ? String(p.nachname).slice(0, 1) + '.' : '']
        .filter(Boolean)
        .map(escapeHtml)
        .join(' '),
    );
  if (rows.length > 3) names.push('+' + (rows.length - 3) + ' weitere');
  return names.length ? '<small>' + names.join(' · ') + '</small>' : '';
}
const taskRow = (icon, label, count, action, kind = '', names = []) =>
  `<button class="task-row ${count ? kind : ''}" onclick="${action}">${svg(icon)}<span>${label}${previewNames(names)}</span><strong>${count}</strong>${svg('chevron-right')}</button>`;

function renderOverview() {
  const kids = people.filter((p) => hasRole(p, 'sternsinger'));
  const incomplete = groupsInDisplayOrder().filter((g) => !isGroupComplete(g));
  const missing = kids.filter((p) => !p.einverstaendnis);
  const noPhoto = kids.filter((p) => !p.fotoEinverstaendnis);
  const noRole = people.filter((p) => hasAnyGroupRole(p) && !p.groupId);
  const helpers = people.filter((p) => hasRole(p, 'helfer') && !p.taetigkeiten?.length);
  const noRoute = groups.filter((g) => !g.streetAssignments?.length);
  const unassignedHouses = appSettings.houseRegistrations.filter(
    (h) => !groups.some((g) => g.id === h.groupId),
  );
  const action = appSettings.action;
  const date = action.date || `${action.year || getNextSternsingerYear()}-01-06`;
  byId('actionDate').textContent = 'Aktion am ' + formatDateDE(date);
  const jobs = [
    taskRow('users-round', 'Unvollständige Gruppen', incomplete.length, "showGroups('incomplete')"),
    taskRow(
      'file-text',
      'Einverständnis fehlt',
      missing.length,
      "showChildren('consent')",
      'pending',
      missing,
    ),
    taskRow(
      'camera-off',
      'Kinder ohne Fotoerlaubnis',
      noPhoto.length,
      "showChildren('photo')",
      'danger',
      noPhoto,
    ),
    taskRow('user-round', 'Personen ohne Gruppe', noRole.length, 'showUnassigned()'),
    taskRow('route', 'Gruppen ohne Straßen', noRoute.length, "showGroups('route')"),
    taskRow('hand-helping', 'Helfer ohne Einsatz', helpers.length, 'showFreeHelpers()'),
  ];
  if (appSettings.houseEnabled !== false)
    jobs.push(taskRow('house', 'Hausanmeldungen ohne Gruppe', unassignedHouses.length, 'showOpenHouses()'));
  const entries = incomplete
    .map(
      (
        g,
      ) => `<button class="group-link" data-id="${escapeHtml(g.id)}" onclick="showGroups('',this.dataset.id)">
      <span><strong>${escapeHtml(g.name)}</strong><small>${missingRoles(g)
        .map((row) => escapeHtml(row.split(' (')[0]))
        .join(' · ')}</small></span>${svg('chevron-right')}</button>`,
    )
    .join('');
  byId('overviewBody').innerHTML =
    `<section><div class="list-heading"><h2 class="subheading">Planungsstand</h2></div>${jobs.join('')}</section>
    <section><div class="list-heading"><h2 class="subheading">Offene Rollen</h2><button class="quiet text-link" onclick="showGroups('')">Alle Gruppen ${svg('arrow-right')}</button></div>
    ${
      entries ||
      (groups.length
        ? `<p class="success">${svg('circle-check')} Alle Pflichtrollen sind besetzt.</p>`
        : `<p>Noch keine Gruppen angelegt.</p><button class="btn" onclick="showGroups('');addGroup()">${svg('plus')}Erste Gruppe anlegen</button>`)
    }
    </section>`;
  if (
    !people.length &&
    !groups.length &&
    !(appSettings.houseEnabled !== false && appSettings.houseRegistrations.length)
  ) {
    byId('overviewBody').innerHTML =
      `<section><div class="list-heading"><h2 class="subheading">Personen & Gruppen</h2></div>
      <p>Für die aktuelle Aktion sind noch keine Personen erfasst.</p>
      <div class="actions"><button class="btn btn-primary" onclick="focusNewPerson()">${svg('user-round-plus')}Person anlegen</button>
      <button onclick="openSettings('dataSettingsCard')">${svg('upload')}Daten importieren</button></div></section>
      <section><div class="list-heading"><h2 class="subheading">Vorbereitung</h2></div>
      <button class="group-link" onclick="openSettings('centralSettingsCard')">Termine und Kirche festlegen ${svg('chevron-right')}</button>
      <button class="group-link" onclick="showGroups('');addGroup()">Erste Gruppe anlegen ${svg('plus')}</button>
      <button class="group-link" onclick="openSettings('streetSettingsCard')">Straßen einrichten ${svg('chevron-right')}</button></section>`;
  }
}
function resetChildrenFilters() {
  for (const id of ['searchSternsinger', 'statusSternsinger', 'photoFilter', 'consentFilter'])
    byId(id).value = '';
  renderPersonCategory('sternsinger');
}
function showChildren(mode) {
  resetChildrenFilters();
  byId(mode + 'Filter').value = 'missing';
  activateTab('sternsinger-tab');
}
function showFreeHelpers() {
  byId('searchHelfer').value = '';
  byId('helperFilter').value = 'open';
  activateTab('helpers-tab');
}
function showOpenHouses() {
  byId('houseAssignSearch').value = '';
  byId('houseAssignmentFilter').value = 'open';
  activateTab('print-tab');
  byId('printHouseAssignmentSection').scrollIntoView();
}
function showUnassigned() {
  byId('filterStatus').value = 'group-ready';
  byId('searchPersons').value = byId('filterCategory').value = '';
  activateTab('all-persons-tab');
}
function showGroups(filter = '', id = '') {
  byId('searchGroups').value = '';
  byId('filterGroups').value = filter;
  if (id) collapsedGroups[id] = false;
  activateTab('groups-tab');
  if (id) {
    const card = [...document.querySelectorAll('.group-card')].find((el) => el.dataset.groupId === id);
    card?.querySelector('.group-identity')?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: 'start' });
  }
}

function updateStats() {
  const eligible = people.filter(hasAnyGroupRole);
  const open = eligible.filter((p) => !p.groupId).length;
  byId('statsContainer').innerHTML =
    `<button onclick="showGroups('complete')"><b>${groups.filter(isGroupComplete).length} / ${groups.length}</b> Gruppen vollständig</button>
    <button onclick="showUnassigned()"><b>${open}</b> ohne Gruppe</button>
    <span><b>${eligible.length - open}</b> von ${eligible.length} Personen zugewiesen</span>`;
  if (!groups.length) byId('groupEmpty').hidden = true;
  document.querySelector('#groups-tab .filter-section').hidden = !groups.length;
}
function filterGroups() {
  const term = byId('searchGroups').value.toLocaleLowerCase('de').trim();
  const status = byId('filterGroups').value;
  const cards = new Map(
    [...document.querySelectorAll('.group-card')].map((card) => [card.dataset.groupId, card]),
  );
  let visible = 0;
  for (const g of groups) {
    const card = cards.get(String(g.id));
    if (!card) continue;
    const matchesStatus =
      !status ||
      (status === 'route' ? !g.streetAssignments?.length : (status === 'complete') === isGroupComplete(g));
    const text = [
      g.name,
      groupStreetSummaryPlain(g),
      ...ROWS.map((row) => validGroupSlotPerson(g, row))
        .filter(Boolean)
        .map((p) => p.vorname + ' ' + p.nachname),
      ...appSettings.meetingPoints.filter((m) => g.meetingPointIds?.includes(m.id)).map((m) => m.place),
    ].join(' ');
    card.hidden = !matchesStatus || !text.toLocaleLowerCase('de').includes(term);
    if (!card.hidden) visible++;
  }
  byId('groupEmpty').hidden = !groups.length || !!visible;
  updateCollapseLabel();
}
function updateCollapseLabel() {
  const button = document.querySelector('#groups-tab .collapse-btn');
  button.textContent = groups.some((g) => !collapsedGroups[g.id]) ? 'Alle einklappen' : 'Alle ausklappen';
}
function togglePeoplePanel() {
  const open = byId('personSidebar').parentElement.classList.toggle('with-people');
  byId('peopleToggle').setAttribute('aria-expanded', String(open));
  if (open) byId('searchDataList').focus({ preventScroll: true });
}
function warnings(p) {
  if (!hasRole(p, 'sternsinger')) return '';
  return `${!p.fotoEinverstaendnis ? '<span class="photo-warning">' + svg('camera-off') + 'Keine Fotos</span>' : ''}${!p.einverstaendnis ? '<span class="missing-note">Erklärung fehlt</span>' : ''}`;
}
function personNotes(p) {
  const child = hasRole(p, 'sternsinger');
  return [p.info, child && p.sternsingerNotiz, child && foodSummaryPlain(p)]
    .filter(Boolean)
    .map((line) => `<div class="note">${escapeHtml(line)}</div>`)
    .join('');
}
function sortHeading(key, title) {
  const active = sortOrder.allDataTable === key;
  const asc = sortDirection.allDataTable === 'asc';
  return `<button class="sort-heading" onclick="changeSortTable('${key}')" aria-label="Nach ${title} sortieren">${title}${active ? svg(asc ? 'arrow-up' : 'arrow-down') : ''}</button>`;
}
function peopleTable(rows, category) {
  const all = category === 'all',
    kids = category === 'sternsinger';
  const columns = kids ? '<th class="permissions">Einwilligungen</th><th class="docs">Erklärung</th>' : '';
  return `<table class="group-table people-table ${kids ? 'children' : ''}">
    <thead><tr><th>${all ? sortHeading('vorname', 'Vorname') + ' ' + sortHeading('nachname', 'Nachname') : 'Name'}</th>
      ${all ? '<th>' + sortHeading('category', 'Rollen') + '</th>' : ''}
      <th>${all ? sortHeading('groupId', 'Gruppe') : 'Gruppe'}</th><th>Kontakt</th>
      <th>${kids || all ? 'Hinweise & Essen' : 'Hinweise'}</th>${columns}<th class="operations">Aktionen</th></tr></thead>
    <tbody>${rows
      .map((p) => {
        const group = all ? groupNameForPerson(p) : groupForPersonRole(p.id, category)?.name;
        const check = (field, action, title) =>
          `<label class="inline-check"><input type="checkbox" ${p[field] ? 'checked' : ''} onchange="${action}" aria-label="${title} für ${fullName(p)}">${title}</label>`;
        return `<tr><td><button class="person-name" onclick="editPerson('${p.id}')">${fullName(p)}</button>
        ${warnings(p)}${!all && getPersonRoles(p).length > 1 ? '<div class="secondary">' + roleBadgesHtml(p) + '</div>' : ''}</td>
        ${all ? '<td>' + escapeHtml(getPersonRoleLabel(p)) + '</td>' : ''}
        <td>${group ? escapeHtml(group) : '<span class="secondary">' + (all && !hasAnyGroupRole(p) ? '–' : 'Noch frei') + '</span>'}</td>
        <td>${p.tel ? `<a class="phone" href="tel:${escapeHtml(p.tel.replace?.(/[^\d+]/g, '') || '')}">${escapeHtml(p.tel)}</a>` : ''}<div class="secondary">${escapeHtml(p.adresse || '')}</div>${!p.tel && !p.adresse ? '–' : ''}</td>
        <td>${personNotes(p) || '–'}</td>
        ${
          kids
            ? `<td>${check('einverstaendnis', `toggleConsent('${p.id}',this.checked)`, 'Einverständnis')}
          ${check('fotoEinverstaendnis', `confirmPhotoConsent('${p.id}',this)`, 'Fotos')}
          ${check('infoNaechsteAktion', `toggleNextActionInfo('${p.id}',this.checked)`, 'Wieder informieren')}</td>
          <td>${consentDocumentCell(p)}</td>`
            : ''
        }
        <td><div class="row-actions">${tool('pencil', 'Person bearbeiten', `editPerson('${p.id}')`)}${tool('trash-2', 'Person löschen', `deletePerson('${p.id}')`, 'danger')}</div></td></tr>`;
      })
      .join('')}</tbody></table>`;
}

const settingsNames = {
  centralSettingsCard: 'Zentrale Angaben',
  meetingPointCard: 'Treffpunkte',
  streetSettingsCard: 'Straßen',
  actionLifecycleCard: 'Jahreswechsel',
  accountPasswordCard: 'Mein Konto',
  userManagementCard: 'Benutzer',
  smtpSettingsCard: 'E-Mail',
  privacySettingsCard: 'Datenschutz',
  dataSettingsCard: 'Import & Export',
  backupCard: 'Backup',
  archivesCard: 'Archiv',
};
let settingsPanel = 'centralSettingsCard';
function openSettings(id) {
  settingsPanel = id;
  activateTab('settings-tab');
}
function showSettingsPanel(id = settingsPanel) {
  const sections = Object.keys(settingsNames).filter(
    (key) => byId(key) && !byId(key).classList.contains('role-hidden'),
  );
  settingsPanel = sections.includes(id) ? id : sections[0];
  document.querySelectorAll('.settings-card').forEach((section) => {
    section.hidden = section.id !== settingsPanel;
  });
  const picker = byId('settingsPicker');
  picker.hidden = sections.length < 2;
  if (!picker.childElementCount)
    picker.replaceChildren(...sections.map((k) => new Option(settingsNames[k], k)));
  picker.value = settingsPanel;
  const bar = document.querySelector('.settings-jumpbar');
  bar.hidden = sections.length < 2;
  if (!bar.childElementCount)
    bar.innerHTML = sections
      .map(
        (key) =>
          `<button data-panel="${key}" aria-controls="${key}" onclick="showSettingsPanel('${key}')">${settingsNames[key]}</button>`,
      )
      .join('');
  for (const button of bar.children)
    button.setAttribute('aria-pressed', String(button.dataset.panel === settingsPanel));
}
function syncNavigation(tabId) {
  byId('actionYear').textContent = 'Aktion ' + (appSettings.action?.year || getNextSternsingerYear());
  document
    .querySelectorAll('.nav-shortcut')
    .forEach((btn) => btn.classList.toggle('active', btn.dataset.target === tabId));
  document.querySelectorAll('.nav-menu-group').forEach((el) => {
    el.hidden = !el.querySelector('.tab:not(.role-hidden)');
  });
  byId('navMenuTrigger').classList.toggle(
    'active',
    !document.querySelector('.nav-shortcut.active:not(.role-hidden)'),
  );
  document.title =
    (byId('currentSectionLabel').textContent || 'Übersicht') +
    ' · Sternsinger ' +
    byId('actionYear').textContent;
  byId('mainContent').focus({ preventScroll: true });
}

// Label table cells for stacked mobile rows and controls in dynamically created forms.
function describeControls(root) {
  for (const table of root.querySelectorAll('table.group-table')) {
    if (table.dataset.described) continue;
    table.dataset.described = 'true';
    const headers = [...table.querySelectorAll('thead th')].map((e) => e.textContent.trim() || 'Aktionen');
    if (table.classList.contains('people-table')) headers[0] = 'Name';
    table.querySelectorAll('tbody tr').forEach((row) =>
      [...row.cells].forEach((td, i) => {
        td.dataset.label = headers[i] || '';
        const select = td.querySelector('select:not([aria-label])');
        if (select) select.setAttribute('aria-label', headers[i]);
      }),
    );
  }
  for (const btn of root.querySelectorAll('.btn-icon:not([aria-label]),button[title]:not([aria-label])')) {
    if (!btn.textContent.trim() && !btn.title)
      btn.setAttribute('aria-label', btn.classList.contains('btn-delete') ? 'Löschen' : 'Bearbeiten');
  }
  root
    .querySelectorAll('.category-btn')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.classList.contains('active'))));
  root.querySelectorAll('.form-group > label:not([for])').forEach((l) => {
    const f = l.parentElement.querySelector('input,select,textarea');
    if (f && !f.getAttribute('aria-label')) f.setAttribute('aria-label', l.textContent.trim());
  });
  root.querySelectorAll('input[placeholder]:not([aria-label])').forEach((input) => {
    if (!input.labels?.length) input.setAttribute('aria-label', input.placeholder);
  });
}
describeControls(document);
const controlsObserver = new MutationObserver((changes) => {
  const roots = new Set();
  for (const change of changes) {
    if (change.type === 'attributes' && change.target.matches('.category-btn')) {
      change.target.setAttribute('aria-pressed', String(change.target.classList.contains('active')));
    }
    if ([...change.addedNodes].some((n) => n.nodeType === 1)) roots.add(change.target);
  }
  roots.forEach(describeControls);
});
controlsObserver.observe(document.body, {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ['class'],
});

// Limit keyboard focus to the top dialog, including nested confirmations.
const dialogs = [];
const focusables =
  'button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),a[href]';
function visibleFields(root) {
  return [...root.querySelectorAll(focusables)].filter((el) => el.getClientRects().length);
}
document.querySelectorAll('.modal').forEach((modal) => {
  const title = modal.querySelector('.modal-header');
  if (!title.id) title.id = modal.id + 'Title';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', title.id);
  new MutationObserver(() => {
    const index = dialogs.findIndex((d) => d.el === modal);
    if (modal.classList.contains('active') && index < 0) {
      dialogs.push({ el: modal, trigger: document.activeElement });
      const fields = visibleFields(modal);
      if (!modal.contains(document.activeElement))
        (fields.find((el) => el.matches('input:not([type=checkbox])')) || fields[0])?.focus({
          preventScroll: true,
        });
    } else if (!modal.classList.contains('active') && index >= 0) {
      const [{ trigger }] = dialogs.splice(index, 1);
      queueMicrotask(() => trigger?.focus({ preventScroll: true }));
    }
    document.querySelector('.container').inert = !!dialogs.length;
    dialogs.forEach(({ el }, i) => (el.inert = i !== dialogs.length - 1));
  }).observe(modal, { attributes: true, attributeFilter: ['class'] });
});
document.addEventListener('keydown', (e) => {
  const modal = dialogs.at(-1)?.el;
  const panel = byId('navMenuPanel');
  const root = modal || (panel.classList.contains('open') ? panel : null);
  if (!root) return;
  if (e.key === 'Escape' && modal && modal.id !== 'confirmModal') {
    modal
      .querySelector(
        '.modal-buttons .btn-muted,.modal-buttons .btn-secondary,.modal-buttons button:only-child',
      )
      ?.click();
  }
  if (e.key !== 'Tab') return;
  const fields = visibleFields(root);
  if (e.shiftKey && document.activeElement === fields[0]) {
    e.preventDefault();
    fields.at(-1)?.focus();
  } else if (!e.shiftKey && document.activeElement === fields.at(-1)) {
    e.preventDefault();
    fields[0]?.focus();
  }
});

matchMedia('(min-width:1001px)').addEventListener('change', () => closeNavMenu());
