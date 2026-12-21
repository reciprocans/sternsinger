const CAN_MANAGE_PLANNING = CURRENT_ROLE === 'superadmin' || CURRENT_ROLE === 'verwaltung';
const CAN_MANAGE_DONATIONS = CURRENT_ROLE === 'superadmin' || CURRENT_ROLE === 'spenden';

const DEFAULT_HELPER_TASKS = [
  'Aufbau',
  'Fahrdienst',
  'Vorbereitungen',
  'Kleiderausgabe',
  'Küche / Essen',
  'Organisation',
  'Abbau',
  'Gottesdienst-Vorbereitung',
  'Treffpunkte',
  'Fotos',
];

const PERSON_ROLE_ORDER = ['sternsinger', 'begleiter', 'mittagessen', 'helfer'];
const PERSON_ROLE_LABELS = {
  sternsinger: 'Sternsinger',
  begleiter: 'Begleiter',
  mittagessen: 'Mittagessen',
  helfer: 'Helfer',
};
function normalizedRoleList(rawRoles, legacyCategory = '') {
  const roles = [];
  if (Array.isArray(rawRoles)) {
    rawRoles.forEach((role) => {
      if (PERSON_ROLE_ORDER.includes(role) && !roles.includes(role)) roles.push(role);
    });
  }
  if (roles.length) return roles;
  return PERSON_ROLE_ORDER.includes(legacyCategory) ? [legacyCategory] : [];
}
function getPersonRoles(person) {
  if (!person) return [];
  return normalizedRoleList(person.roles, person.category);
}
function hasRole(person, role) {
  return getPersonRoles(person).includes(role);
}
function normalizePersonRoles() {
  people.forEach((person) => {
    const roles = getPersonRoles(person);
    if (!roles.length && PERSON_ROLE_ORDER.includes(person.category)) roles.push(person.category);
    person.roles = roles;
    if (!roles.includes(person.category)) person.category = roles[0] || 'sternsinger';
    if (roles.includes('helfer') && !Array.isArray(person.taetigkeiten)) person.taetigkeiten = [];
  });
}
function roleBadgesHtml(person) {
  return getPersonRoles(person)
    .map((role) => `<span class="person-role-badge">${escapeHtml(getCategoryLabel(role))}</span>`)
    .join('');
}
function getPersonRoleLabel(person) {
  return (
    getPersonRoles(person)
      .map((role) => getCategoryLabel(role))
      .join(' · ') || '—'
  );
}
function selectedRoleList() {
  return PERSON_ROLE_ORDER.filter((role) => selectedRoles.has(role));
}
function hasAnyGroupRole(person) {
  return ['sternsinger', 'begleiter', 'mittagessen'].some((role) => hasRole(person, role));
}
function personHasAssignmentForRole(personId, role) {
  return groups.some((g) => {
    ensureGroupCellsStructure(g);
    return ROWS.some(
      (row) => assignmentCategoryForRow(row) === role && (g.cells[row] || []).includes(personId),
    );
  });
}
function groupForPersonRole(personId, role) {
  return (
    groups.find((g) => {
      ensureGroupCellsStructure(g);
      return ROWS.some(
        (row) => assignmentCategoryForRow(row) === role && (g.cells[row] || []).includes(personId),
      );
    }) || null
  );
}
function normalizeGroupRoleAssignments() {
  groups.forEach((g) => {
    ensureGroupCellsStructure(g);
    ROWS.forEach((row) => {
      const requiredRole = assignmentCategoryForRow(row);
      g.cells[row] = [
        ...new Set(
          (g.cells[row] || []).filter((id) => {
            const person = people.find((p) => p.id === id);
            return person && hasRole(person, requiredRole);
          }),
        ),
      ].slice(0, MAX_PER_CELL);
    });
  });
  people.forEach((person) => refreshPersonGroupId(person.id));
}

function makeId(prefix = 'id') {
  if (window.crypto && crypto.randomUUID) return `${prefix}_${crypto.randomUUID()}`;
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function ensureHelperTasks() {
  people
    .filter((p) => hasRole(p, 'helfer'))
    .forEach((p) => {
      if (!Array.isArray(p.taetigkeiten)) p.taetigkeiten = [];
      p.taetigkeiten = p.taetigkeiten.map((t, idx) => {
        if (typeof t === 'string') {
          return { id: makeId('task'), name: t, detail: '', datum: '', von: '', bis: '' };
        }
        return {
          id: t.id || makeId('task'),
          name: t.name || 'Sonstiges',
          detail: t.detail || t.details || t.beschreibung || '',
          datum: t.datum || '',
          von: t.von || '',
          bis: t.bis || '',
        };
      });
    });
}

function getHelperAssignments() {
  ensureHelperTasks();
  const entries = [];
  people
    .filter((p) => hasRole(p, 'helfer'))
    .forEach((helper) => {
      (helper.taetigkeiten || []).forEach((task) => entries.push({ helper, task }));
    });
  return entries.sort((a, b) => {
    const ka = `${a.task.datum || '9999-99-99'}T${a.task.von || '99:99'}|${a.helper.nachname}|${a.helper.vorname}`;
    const kb = `${b.task.datum || '9999-99-99'}T${b.task.von || '99:99'}|${b.helper.nachname}|${b.helper.vorname}`;
    return ka.localeCompare(kb, 'de');
  });
}

function formatHelperDateHeading(isoDate) {
  if (!isoDate) return 'Ohne Datum';
  const d = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return formatDateDE(isoDate) || isoDate;
  const text = new Intl.DateTimeFormat('de-DE', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(d);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Ein Titel gehört zum Datum, nicht zum Helfer oder zu einer einzelnen Aufgabe.
function normalizeHelperDayTitles(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([date, title]) => {
      const text = typeof title === 'string' ? title.trim().slice(0, 120) : '';
      return /^\d{4}-\d{2}-\d{2}$/.test(date) && text ? [[date, text]] : [];
    }),
  );
}
function getHelperDayTitle(date) {
  return normalizeHelperDayTitles(appSettings.helperDayTitles)[date] || '';
}
function formatHelperDayHeading(date) {
  const title = getHelperDayTitle(date);
  return formatHelperDateHeading(date) + (title ? ' – ' + title : '');
}
let editingHelperDayDate = '';
function openHelperDayTitle(date) {
  if (!CAN_MANAGE_PLANNING || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
  editingHelperDayDate = date;
  const modal = document.getElementById('helperDayTitleModal');
  const input = document.getElementById('helperDayTitleInput');
  document.getElementById('helperDayTitleDate').textContent = formatHelperDateHeading(date);
  input.value = getHelperDayTitle(date);
  modal.classList.add('active');
  input.focus();
  input.select();
}
function closeHelperDayTitle() {
  document.getElementById('helperDayTitleModal').classList.remove('active');
  const date = editingHelperDayDate;
  editingHelperDayDate = '';
  document.querySelectorAll('.helper-day-title-edit').forEach((button) => {
    if (button.dataset.date === date) button.focus();
  });
}
function saveHelperDayTitle() {
  if (!CAN_MANAGE_PLANNING || !/^\d{4}-\d{2}-\d{2}$/.test(editingHelperDayDate)) return;
  const title = document.getElementById('helperDayTitleInput').value.trim().slice(0, 120);
  const titles = normalizeHelperDayTitles(appSettings.helperDayTitles);
  if (title) titles[editingHelperDayDate] = title;
  else delete titles[editingHelperDayDate];
  appSettings.helperDayTitles = titles;
  renderHelpers();
  closeHelperDayTitle();
  saveToStorage();
}
document.addEventListener('keydown', (event) => {
  if (
    event.key === 'Escape' &&
    document.getElementById('helperDayTitleModal')?.classList.contains('active')
  ) {
    event.preventDefault();
    closeHelperDayTitle();
  }
});

function groupHelperAssignmentsByDate(assignments = getHelperAssignments()) {
  const grouped = new Map();
  assignments.forEach((entry) => {
    const key = entry.task.datum || '';
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(entry);
  });
  return [...grouped.entries()].sort(([a], [b]) => {
    if (!a && b) return 1;
    if (a && !b) return -1;
    return a.localeCompare(b);
  });
}

function normalizeHelperTaskCatalog(values) {
  const seen = new Set();
  return (Array.isArray(values) ? values : DEFAULT_HELPER_TASKS).flatMap((value) => {
    if (typeof value !== 'string') return [];
    const name = value.trim();
    const key = name.toLocaleLowerCase('de-DE');
    if (!name || name.length > 120 || key === 'sonstiges' || seen.has(key)) return [];
    seen.add(key);
    return [name];
  });
}

function getHelperTaskCatalog() {
  return normalizeHelperTaskCatalog(appSettings.helperTaskCatalog);
}

function fillHelperTaskSelect(select, selectedName = select?.value || '') {
  if (!select) return;
  const catalog = getHelperTaskCatalog();
  select.innerHTML = [...catalog, 'Sonstiges']
    .map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`)
    .join('');
  if (catalog.includes(selectedName) || selectedName === 'Sonstiges') select.value = selectedName;
}

function renderHelperCatalog() {
  const list = document.getElementById('helperCatalogList');
  if (!list) return;
  const catalog = getHelperTaskCatalog();
  list.innerHTML = catalog.length
    ? catalog
        .map(
          (name, index) =>
            `<div class="helper-catalog-item"><span>${escapeHtml(name)}</span><button type="button" class="btn-icon btn-delete" onclick="removeHelperCatalogTask(${index})" title="Aufgabe aus Auswahl entfernen" aria-label="${escapeHtml(name)} aus Auswahl entfernen">${svg('trash-2')}</button></div>`,
        )
        .join('')
    : '<p class="settings-help">Noch keine eigenen Aufgaben. „Sonstiges“ ist weiterhin verfügbar.</p>';
}

function toggleHelperCatalog() {
  const panel = document.getElementById('helperCatalogPanel');
  if (!panel) return;
  panel.hidden = !panel.hidden;
  document.getElementById('helperCatalogToggle')?.setAttribute('aria-expanded', String(!panel.hidden));
  if (!panel.hidden) {
    renderHelperCatalog();
    document.getElementById('helperCatalogName')?.focus();
  }
}

function addHelperCatalogTask() {
  if (!CAN_MANAGE_PLANNING) return;
  const input = document.getElementById('helperCatalogName');
  const name = (input?.value || '').trim();
  if (!name || name.length > 120) {
    showToast('Bitte eine Aufgabe mit 1–120 Zeichen eingeben.', '#e74c3c');
    return;
  }
  const catalog = getHelperTaskCatalog();
  const key = name.toLocaleLowerCase('de-DE');
  if (key === 'sonstiges' || catalog.some((item) => item.toLocaleLowerCase('de-DE') === key)) {
    showToast('Diese Aufgabe gibt es bereits.', '#e74c3c');
    return;
  }
  appSettings.helperTaskCatalog = [...catalog, name];
  if (input) input.value = '';
  renderHelpers();
  const select = document.getElementById('helperAssignTask');
  if (select) select.value = name;
  toggleGlobalOtherTask();
  saveToStorage();
}

async function removeHelperCatalogTask(index) {
  if (!CAN_MANAGE_PLANNING) return;
  const name = getHelperTaskCatalog()[index];
  if (!name) return;
  const ok = await askConfirm(
    'Aufgabe aus Auswahl entfernen?',
    `„${name}“ wird aus dem Dropdown entfernt. Alle bereits geplanten Einsätze bleiben unverändert.`,
    'Entfernen',
  );
  if (!ok) return;
  appSettings.helperTaskCatalog = getHelperTaskCatalog().filter((item) => item !== name);
  renderHelpers();
  saveToStorage();
}

function renderHelpers() {
  const helpers = people
    .filter((p) => hasRole(p, 'helfer'))
    .sort((a, b) => `${a.nachname} ${a.vorname}`.localeCompare(`${b.nachname} ${b.vorname}`, 'de'));
  ensureHelperTasks();

  const personSelect = document.getElementById('helperAssignPerson');
  const taskSelect = document.getElementById('helperAssignTask');
  const c = document.getElementById('helpersTable');
  const peopleTable = document.getElementById('helperPeopleTable');
  const stats = document.getElementById('helferStats');
  if (!c) return;

  const helperSearch = (document.getElementById('searchHelfer')?.value || '').trim().toLowerCase();
  const filter = document.getElementById('helperFilter').value;
  const filteredHelpers = helpers
    .filter((h) => !filter || (filter === 'planned') === !!h.taetigkeiten?.length)
    .filter(
      (h) =>
        !helperSearch ||
        `${h.vorname} ${h.nachname} ${h.tel || ''} ${h.adresse || ''}`.toLowerCase().includes(helperSearch),
    );
  const allAssignments = getHelperAssignments();
  if (stats)
    stats.innerHTML = `
      <div class="person-stat"><strong>${helpers.length}</strong><span>Helfer gesamt</span></div>
      <div class="person-stat"><strong>${allAssignments.length}</strong><span>geplante Einsätze</span></div>
      <div class="person-stat"><strong>${new Set(allAssignments.filter((x) => x.task.datum).map((x) => x.task.datum)).size}</strong><span>Einsatztage</span></div>`;
  if (peopleTable) {
    peopleTable.innerHTML = filteredHelpers.length
      ? `<table class="group-table"><thead><tr><th>Name</th><th>Adresse</th><th>Telefon</th><th>Einsätze</th><th></th></tr></thead><tbody>
      ${filteredHelpers.map((h) => `<tr><td><strong>${escapeHtml(h.vorname)} ${escapeHtml(h.nachname)}</strong>${getPersonRoles(h).length > 1 ? `<div class="person-role-badges">${roleBadgesHtml(h)}</div>` : ''}</td><td>${escapeHtml(h.adresse || '-')}</td><td>${escapeHtml(h.tel || '-')}</td><td>${(h.taetigkeiten || []).length}</td><td><div class="row-actions"><button type="button" class="btn-icon btn-edit" onclick="editPerson('${h.id}')" title="Person bearbeiten">${svg('pencil')}</button><button type="button" class="btn-icon btn-delete" onclick="deletePerson('${h.id}')" title="Person löschen">${svg('trash-2')}</button></div></td></tr>`).join('')}
      </tbody></table>`
      : '<div class="schedule-empty">Keine passenden Helfer gefunden.</div>';
  }

  if (personSelect) {
    const previous = personSelect.value;
    personSelect.innerHTML = helpers.length
      ? helpers
          .map((h) => `<option value="${h.id}">${escapeHtml(h.vorname)} ${escapeHtml(h.nachname)}</option>`)
          .join('')
      : '<option value="">Keine Helfer vorhanden</option>';
    if (helpers.some((h) => h.id === previous)) personSelect.value = previous;
  }
  fillHelperTaskSelect(taskSelect);
  toggleGlobalOtherTask();
  renderHelperCatalog();

  if (helpers.length === 0) {
    c.innerHTML =
      '<div class="schedule-empty">Noch keine Helfer vorhanden. Lege zuerst eine Person mit der Rolle „Helfer“ an.</div>';
    return;
  }
  if (allAssignments.length === 0) {
    c.innerHTML = '<div class="schedule-empty">Noch keine Helfereinsätze geplant.</div>';
    return;
  }

  c.innerHTML = groupHelperAssignmentsByDate(allAssignments)
    .map(
      ([date, assignments]) => `
    <section class="helper-day-group">
      <div class="helper-day-head">
        <div class="helper-day-heading"><span class="helper-day-kicker">Einsatztag</span><h3>${escapeHtml(formatHelperDateHeading(date))}${getHelperDayTitle(date) ? ` <span class="helper-day-title">– ${escapeHtml(getHelperDayTitle(date))}</span>` : ''}</h3></div>
        <div class="helper-day-tools"><span class="helper-day-count">${assignments.length} Einsatz${assignments.length === 1 ? '' : 'e'}</span>${CAN_MANAGE_PLANNING && /^\d{4}-\d{2}-\d{2}$/.test(date) ? `<button type="button" class="btn btn-secondary btn-compact helper-day-title-edit" data-date="${escapeHtml(date)}" onclick="openHelperDayTitle(this.dataset.date)" aria-label="${getHelperDayTitle(date) ? 'Titel bearbeiten' : 'Titel hinzufügen'} für ${escapeHtml(formatHelperDateHeading(date))}" title="Titel des Einsatztages bearbeiten">${svg('pencil')} <span>${getHelperDayTitle(date) ? 'Titel bearbeiten' : 'Titel hinzufügen'}</span></button>` : ''}</div>
      </div>
      <div class="table-card helper-day-table"><table class="group-table">
        <thead><tr><th>Zeit</th><th>Aufgabe</th><th>Präzisierung</th><th>Helfer</th><th>Telefon</th></tr></thead>
        <tbody>${assignments
          .map(
            ({ helper, task }) => `
          <tr>
            <td><strong>${escapeHtml(task.von || '-')}</strong>${task.bis ? ` – ${escapeHtml(task.bis)}` : ''}</td>
            <td><div class="helper-task-cell"><strong>${escapeHtml(task.name || 'Sonstiges')}</strong><div class="row-actions"><button type="button" class="btn-icon btn-edit" onclick="openHelperTaskEdit('${helper.id}','${task.id}')" title="Einsatz bearbeiten" aria-label="Einsatz bearbeiten">${svg('pencil')}</button><button type="button" class="btn-icon btn-delete" onclick="removeHelperTask('${helper.id}','${task.id}')" title="Einsatz löschen" aria-label="Einsatz löschen">${svg('trash-2')}</button></div></div></td>
            <td>${escapeHtml(task.detail || '—')}</td>
            <td>${escapeHtml(helper.vorname)} ${escapeHtml(helper.nachname)}</td>
            <td>${escapeHtml(helper.tel || '-')}</td>
          </tr>`,
          )
          .join('')}</tbody>
      </table></div>
    </section>`,
    )
    .join('');
}

function toggleGlobalOtherTask() {
  const sel = document.getElementById('helperAssignTask');
  const wrap = document.getElementById('helperOtherWrap');
  if (!sel || !wrap) return;
  wrap.hidden = sel.value !== 'Sonstiges';
}

function addHelperAssignment() {
  const personId = document.getElementById('helperAssignPerson')?.value;
  const p = people.find((x) => x.id === personId && hasRole(x, 'helfer'));
  if (!p) {
    showToast('Bitte einen Helfer auswählen!', '#e74c3c');
    return;
  }

  const sel = document.getElementById('helperAssignTask');
  let name = sel?.value || '';
  if (name === 'Sonstiges') {
    name = (document.getElementById('helperAssignOther')?.value || '').trim();
    if (!name) {
      showToast('Bitte die andere Aufgabe angeben!', '#e74c3c');
      return;
    }
  }
  const detail = (document.getElementById('helperAssignDetail')?.value || '').trim();
  const datum = document.getElementById('helperAssignDate')?.value || '';
  const von = document.getElementById('helperAssignFrom')?.value || '';
  const bis = document.getElementById('helperAssignTo')?.value || '';
  if (!datum || !von) {
    showToast('Bitte Datum und Startzeit angeben!', '#e74c3c');
    return;
  }
  if (bis && bis < von) {
    showToast('Die Endzeit darf nicht vor der Startzeit liegen!', '#e74c3c');
    return;
  }

  if (!Array.isArray(p.taetigkeiten)) p.taetigkeiten = [];
  p.taetigkeiten.push({ id: makeId('task'), name, detail, datum, von, bis });
  const detailInput = document.getElementById('helperAssignDetail');
  const otherInput = document.getElementById('helperAssignOther');
  if (detailInput) detailInput.value = '';
  if (otherInput) otherInput.value = '';
  saveToStorage();
  renderHelpers();
  showToast('Helfereinsatz hinzugefügt!');
}

let editingHelperTask = null;

function openHelperTaskEdit(personId, taskId) {
  ensureHelperTasks();
  const source = people.find((p) => p.id === personId && hasRole(p, 'helfer'));
  const task = source?.taetigkeiten?.find((t) => t.id === taskId);
  if (!source || !task) {
    showToast('Einsatz wurde nicht gefunden.', '#e74c3c');
    return;
  }
  editingHelperTask = { personId, taskId };
  const helpers = people
    .filter((p) => hasRole(p, 'helfer'))
    .sort((a, b) =>
      `${a.vorname} ${a.nachname}`.localeCompare(`${b.vorname} ${b.nachname}`, 'de', { sensitivity: 'base' }),
    );
  const personSelect = document.getElementById('helperEditPerson');
  const taskSelect = document.getElementById('helperEditTask');
  personSelect.innerHTML = helpers
    .map((h) => `<option value="${h.id}">${escapeHtml(h.vorname)} ${escapeHtml(h.nachname)}</option>`)
    .join('');
  personSelect.value = personId;
  fillHelperTaskSelect(taskSelect, task.name);
  const isStandard = getHelperTaskCatalog().includes(task.name);
  taskSelect.value = isStandard ? task.name : 'Sonstiges';
  document.getElementById('helperEditOther').value = isStandard ? '' : task.name || '';
  document.getElementById('helperEditDetail').value = task.detail || '';
  document.getElementById('helperEditDate').value = task.datum || '';
  document.getElementById('helperEditFrom').value = task.von || '';
  document.getElementById('helperEditTo').value = task.bis || '';
  toggleHelperEditOtherTask();
  document.getElementById('helperTaskEditModal')?.classList.add('active');
}

function toggleHelperEditOtherTask() {
  const sel = document.getElementById('helperEditTask');
  const wrap = document.getElementById('helperEditOtherWrap');
  if (wrap) wrap.hidden = sel?.value !== 'Sonstiges';
}

function closeHelperTaskEdit() {
  document.getElementById('helperTaskEditModal')?.classList.remove('active');
  editingHelperTask = null;
}

function saveHelperTaskEdit() {
  if (!editingHelperTask) return;
  const source = people.find((p) => p.id === editingHelperTask.personId && hasRole(p, 'helfer'));
  const task = source?.taetigkeiten?.find((t) => t.id === editingHelperTask.taskId);
  const targetId = document.getElementById('helperEditPerson')?.value;
  const target = people.find((p) => p.id === targetId && hasRole(p, 'helfer'));
  if (!source || !task || !target) {
    showToast('Einsatz oder Helfer wurde nicht gefunden.', '#e74c3c');
    return;
  }
  const taskChoice = document.getElementById('helperEditTask')?.value || '';
  let name = taskChoice;
  if (taskChoice === 'Sonstiges') {
    name = (document.getElementById('helperEditOther')?.value || '').trim();
    if (!name) {
      showToast('Bitte die andere Aufgabe angeben!', '#e74c3c');
      return;
    }
  }
  const detail = (document.getElementById('helperEditDetail')?.value || '').trim();
  const datum = document.getElementById('helperEditDate')?.value || '';
  const von = document.getElementById('helperEditFrom')?.value || '';
  const bis = document.getElementById('helperEditTo')?.value || '';
  if (!datum || !von) {
    showToast('Bitte Datum und Startzeit angeben!', '#e74c3c');
    return;
  }
  if (bis && bis < von) {
    showToast('Die Endzeit darf nicht vor der Startzeit liegen!', '#e74c3c');
    return;
  }
  const updated = { ...task, name, detail, datum, von, bis };
  if (target.id !== source.id) {
    source.taetigkeiten = source.taetigkeiten.filter((t) => t.id !== task.id);
    if (!Array.isArray(target.taetigkeiten)) target.taetigkeiten = [];
    target.taetigkeiten.push(updated);
  } else {
    Object.assign(task, updated);
  }
  saveToStorage();
  closeHelperTaskEdit();
  renderHelpers();
  renderPrintCenter();
  showToast('Helfereinsatz aktualisiert!');
}

async function removeHelperTask(personId, taskId) {
  const p = people.find((x) => x.id === personId);
  if (!p || !Array.isArray(p.taetigkeiten)) return;
  const task = p.taetigkeiten.find((t) => t.id === taskId);
  const ok = await askConfirm(
    'Helfereinsatz löschen?',
    `${task?.name || 'Diesen Einsatz'} bei ${p.vorname} ${p.nachname} wirklich löschen?`,
    'Löschen',
  );
  if (!ok) return;
  p.taetigkeiten = p.taetigkeiten.filter((t) => t.id !== taskId);
  saveToStorage();
  renderHelpers();
  renderPrintCenter();
  showToast('Helfereinsatz gelöscht!');
}

let people = [];
let groups = [];
let appSettings = {};
let selectedCategory = 'sternsinger';
let selectedRoles = new Set(['sternsinger']);
let editingPersonId = null;
let renamingGroupId = null;
let collapsedGroups = {};
let assignmentTarget = null;

const ROWS = [
  'Sternträger',
  'Sternhüter',
  'Kaspar (Weißer)',
  'Melchior (Brauner)',
  'Balthasar (Schwarzer)',
  'Begleiter',
  'Mittagessen',
];
const MAX_PER_CELL = 1;
const MAX_GROUP_SIZE = ROWS.length;

function ensureGroupCellsStructure(group) {
  if (!group.cells || typeof group.cells !== 'object') {
    group.cells = {};
  }
  ROWS.forEach((row) => {
    if (!Array.isArray(group.cells[row])) {
      group.cells[row] = [];
    }
  });
}

function getNextSternsingerYear() {
  const now = new Date();
  let year = now.getFullYear();
  const endOfJan6 = new Date(year, 0, 6, 23, 59, 59);
  if (now > endOfJan6) year += 1;
  return year;
}

function ensureAppSettings() {
  const year = getNextSternsingerYear();
  if (!appSettings || typeof appSettings !== 'object') appSettings = {};
  if (!appSettings.kleiderDatum) appSettings.kleiderDatum = `${year}-01-03`;
  if (appSettings.kleiderZeit === undefined) appSettings.kleiderZeit = '';
  const kleiderAbstand = Number(appSettings.kleiderAbstand);
  appSettings.kleiderAbstand =
    Number.isSafeInteger(kleiderAbstand) && kleiderAbstand >= 0 ? kleiderAbstand : 0;
  if (!appSettings.gdDatum) appSettings.gdDatum = `${year}-01-06`;
  if (appSettings.gdZeit === undefined) appSettings.gdZeit = '';
  if (appSettings.kirche === undefined) appSettings.kirche = 'St. Peter und Paul Sulz';
  if (appSettings.streetPostcode === undefined) appSettings.streetPostcode = '';
  if (appSettings.streetCity === undefined) appSettings.streetCity = '';
  if (appSettings.streetSearchRadius === undefined) appSettings.streetSearchRadius = 1400;
  if (!Array.isArray(appSettings.streets)) appSettings.streets = [];
  if (!Array.isArray(appSettings.meetingPoints)) appSettings.meetingPoints = [];
  appSettings.streets = appSettings.streets
    .map((street) =>
      typeof street === 'string'
        ? { id: makeId('street'), name: street, postcode: '', city: '', source: 'manual' }
        : {
            id: street.id || makeId('street'),
            name: street.name || '',
            postcode: street.postcode || '',
            city: street.city || '',
            source: street.source || 'manual',
          },
    )
    .filter((street) => street.name.trim());
  if (!Array.isArray(appSettings.archives)) appSettings.archives = [];
  appSettings.helperDayTitles = normalizeHelperDayTitles(appSettings.helperDayTitles);
  if (!appSettings.action || typeof appSettings.action !== 'object') {
    const inferredDate = appSettings.gdDatum || `${year}-01-06`;
    const inferredYear = parseInt(String(inferredDate).slice(0, 4), 10) || year;
    appSettings.action = {
      id: makeId('action'),
      year: inferredYear,
      date: inferredDate,
      label: `Sternsinger ${inferredYear}`,
      status: 'active',
      startedAt: new Date().toISOString(),
    };
  }
  if (!appSettings.action.date) appSettings.action.date = appSettings.gdDatum || `${year}-01-06`;
  if (!appSettings.action.year)
    appSettings.action.year = parseInt(String(appSettings.action.date).slice(0, 4), 10) || year;
  if (!appSettings.action.label) appSettings.action.label = `Sternsinger ${appSettings.action.year}`;
  if (!appSettings.action.status) appSettings.action.status = 'active';
  if (appSettings.houseEnabled === undefined) appSettings.houseEnabled = true;
  if (!Array.isArray(appSettings.houseRegistrations)) appSettings.houseRegistrations = [];
  appSettings.houseRegistrations = appSettings.houseRegistrations.map((h) => ({
    id: h.id || makeId('house'),
    vorname: h.vorname || '',
    nachname: h.nachname || '',
    strasse: h.strasse || '',
    plz: h.plz || '',
    stadt: h.stadt || '',
    telefon: h.telefon || '',
    infos: h.infos || '',
    groupId: h.groupId || null,
    lat: h.lat ?? null,
    lon: h.lon ?? null,
    createdAt: h.createdAt || new Date().toISOString(),
  }));
  if (appSettings.houseDefaultPostcode === undefined)
    appSettings.houseDefaultPostcode = appSettings.streetPostcode || '';
  if (appSettings.houseDefaultCity === undefined) appSettings.houseDefaultCity = appSettings.streetCity || '';
  if (!appSettings.donations || typeof appSettings.donations !== 'object') appSettings.donations = {};
  if (appSettings.donations.date === undefined) appSettings.donations.date = '';
  if (appSettings.donations.auditor1 === undefined) appSettings.donations.auditor1 = '';
  if (appSettings.donations.auditor2 === undefined) appSettings.donations.auditor2 = '';
  if (!appSettings.donations.records || typeof appSettings.donations.records !== 'object')
    appSettings.donations.records = {};
  if (appSettings.donations.started === undefined)
    appSettings.donations.started = !!(appSettings.donations.auditor1 && appSettings.donations.auditor2);
  if (appSettings.donations.closed === undefined) appSettings.donations.closed = false;
  if (appSettings.donations.closedAt === undefined) appSettings.donations.closedAt = '';
  if (appSettings.donations.closedBy === undefined) appSettings.donations.closedBy = '';
  if (!appSettings.privacy || typeof appSettings.privacy !== 'object') appSettings.privacy = {};
  if (appSettings.privacy.controllerName === undefined) appSettings.privacy.controllerName = '';
  if (appSettings.privacy.controllerContact === undefined) appSettings.privacy.controllerContact = '';
  if (appSettings.privacy.retentionYears === undefined) appSettings.privacy.retentionYears = 3;
  if (appSettings.privacy.auditRetentionDays === undefined) appSettings.privacy.auditRetentionDays = 180;
  if (appSettings.privacy.externalMapsEnabled === undefined) appSettings.privacy.externalMapsEnabled = true;
}

function ensureGroupStreetAssignments(g) {
  if (!Array.isArray(g.streetAssignments)) g.streetAssignments = [];
  g.streetAssignments = g.streetAssignments
    .map((a) => ({
      id: a.id || makeId('route'),
      streetId: a.streetId || '',
      streetName: a.streetName || '',
      section: a.section || '',
    }))
    .filter((a) => a.streetId || a.streetName);
}

function ensureGroupExtraFields(g) {
  ensureAppSettings();
  ensureGroupStreetAssignments(g);
  if (!Array.isArray(g.meetingPointIds)) g.meetingPointIds = [];
  if (!g.extra) g.extra = {};
  if (!g.extra.kleiderDatum) g.extra.kleiderDatum = appSettings.kleiderDatum;
  if (g.extra.kleiderZeit === undefined) g.extra.kleiderZeit = appSettings.kleiderZeit;
  if (!g.extra.gdDatum) g.extra.gdDatum = appSettings.gdDatum;
  if (g.extra.gdZeit === undefined) g.extra.gdZeit = appSettings.gdZeit;
  if (g.extra.gestartetUm === undefined) g.extra.gestartetUm = '';
  if (g.extra.zurueckUm === undefined) g.extra.zurueckUm = '';
  if (g.extra.spendenErgebnis === undefined) g.extra.spendenErgebnis = '';
  if (g.extra.geprueftVon === undefined) g.extra.geprueftVon = '';
}

function groupsInDisplayOrder() {
  return [...groups].sort((a, b) => {
    const numA = parseInt(String(a.name || '').match(/\d+/)?.[0], 10) || 0;
    const numB = parseInt(String(b.name || '').match(/\d+/)?.[0], 10) || 0;
    return numA - numB;
  });
}

function updateClothingSchedule() {
  const { kleiderDatum, kleiderZeit, kleiderAbstand } = appSettings;
  if (!kleiderAbstand || !kleiderZeit) return;

  // Use UTC for calendar arithmetic on local dates and times, independent of DST.
  const start = Date.parse(`${kleiderDatum}T${kleiderZeit}Z`);
  if (!Number.isFinite(start)) return;

  groupsInDisplayOrder().forEach((group, index) => {
    if (group.extra?.kleiderTerminManuell) return;
    const slot = new Date(start + index * kleiderAbstand * 60000);
    if (!Number.isFinite(slot.getTime()) || slot.getUTCFullYear() > 9999) return;
    if (!group.extra) group.extra = {};
    const iso = slot.toISOString();
    group.extra.kleiderDatum = iso.slice(0, 10);
    group.extra.kleiderZeit = iso.slice(11, 16);
  });
}

function renderSettings() {
  ensureAppSettings();
  if (CURRENT_ROLE === 'superadmin') {
    loadUserAccounts();
    loadSmtpSettings();
  }
  loadOwnAccount();
  const map = {
    settingsKirche: appSettings.kirche,
    settingsKleiderDatum: appSettings.kleiderDatum,
    settingsKleiderZeit: appSettings.kleiderZeit,
    settingsKleiderAbstand: String(appSettings.kleiderAbstand),
    settingsGdDatum: appSettings.gdDatum,
    settingsGdZeit: appSettings.gdZeit,
    settingsStreetPostcode: appSettings.streetPostcode,
    settingsStreetCity: appSettings.streetCity,
    streetSearchRadius: appSettings.streetSearchRadius,
  };
  Object.entries(map).forEach(([id, value]) => {
    const el = document.getElementById(id);
    if (el) el.value = value || '';
  });
  const radiusValue = document.getElementById('streetSearchRadiusValue');
  if (radiusValue) radiusValue.textContent = `${appSettings.streetSearchRadius || 1400} m`;
  const houseToggle = document.getElementById('settingsHouseEnabled');
  if (houseToggle) houseToggle.checked = appSettings.houseEnabled !== false;
  updateHouseFeatureVisibility();
  renderActionStatus();
  renderMeetingSettings();
  renderStreetMasterList();
  renderArchive();
  renderPrivacySettings();
}

function normalizeMeetingPoints() {
  const ids = new Set();
  appSettings.meetingPoints = appSettings.meetingPoints
    .filter((point) => {
      if (!point || typeof point.id !== 'string' || !point.id || ids.has(point.id)) return false;
      if (typeof point.place !== 'string' || !point.place.trim()) return false;
      if (typeof point.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(point.time)) return false;
      ids.add(point.id);
      return true;
    })
    .sort((a, b) => a.time.localeCompare(b.time) || a.place.localeCompare(b.place, 'de'));
  for (const group of groups) {
    const assigned = Array.isArray(group.meetingPointIds) ? group.meetingPointIds : [];
    group.meetingPointIds = [...new Set(assigned.filter((id) => ids.has(id)))];
  }
}

function editMeetingPoint(pointId) {
  const form = document.getElementById('meetingPointForm');
  const point = appSettings.meetingPoints.find((p) => p.id === pointId);
  form.dataset.pointId = point?.id || '';
  const place = document.getElementById('meetingPlace');
  place.setCustomValidity('');
  place.value = point?.place || '';
  document.getElementById('meetingTime').value = point?.time || '';
  const choices = groupsInDisplayOrder().map((group) => {
    const assigned = point && group.meetingPointIds.includes(point.id);
    return `<label><input type="checkbox" name="group" value="${escapeHtml(group.id)}" ${assigned ? 'checked' : ''}>
                    <span>${escapeHtml(group.name)}</span></label>`;
  });
  document.getElementById('meetingGroups').innerHTML =
    choices.join('') || '<span>Noch keine Gruppen angelegt.</span>';
  document.getElementById('meetingSave').textContent = point
    ? 'Änderungen speichern'
    : 'Treffpunkt hinzufügen';
  document.getElementById('meetingCancel').hidden = !point;
  if (point) {
    form.scrollIntoView({ block: 'center' });
    place.focus({ preventScroll: true });
  }
}

function renderMeetingSettings(resetForm = true) {
  if (resetForm) editMeetingPoint();
  const orderedGroups = groupsInDisplayOrder();
  document.getElementById('meetingList').innerHTML = appSettings.meetingPoints
    .map((point) => {
      const names = orderedGroups.filter((g) => g.meetingPointIds.includes(point.id)).map((g) => g.name);
      return `<div class="meeting-row">
                    <time>${escapeHtml(point.time)} Uhr</time>
                    <div class="meeting-location"><strong>${escapeHtml(point.place)}</strong>
                        <div>${escapeHtml(names.join(', ') || 'Noch kzugewiesen')}</div>
                    </div>
                    <div class="inline-actions" data-point-id="${escapeHtml(point.id)}">
                        <button type="button" class="btn btn-small btn-secondary" onclick="editMeetingPoint(this.parentElement.dataset.pointId)">Bearbeiten</button>
                        <button type="button" class="btn btn-small btn-danger subtle-danger" onclick="deleteMeetingPoint(this.parentElement.dataset.pointId)">Löschen</button>
                    </div>
                </div>`;
    })
    .join('');
}

function setMeetingAssignment(group, pointId, assigned) {
  const ids = new Set(group.meetingPointIds);
  if (assigned) ids.add(pointId);
  else ids.delete(pointId);
  group.meetingPointIds = [...ids];
}

function saveMeetingPoint(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const placeInput = document.getElementById('meetingPlace');
  const place = placeInput.value.trim();
  const time = document.getElementById('meetingTime').value;
  const points = appSettings.meetingPoints;
  const id = form.dataset.pointId || makeId('meeting');
  const duplicate = points.some(
    (p) =>
      p.id !== id && p.time === time && p.place.localeCompare(place, 'de', { sensitivity: 'accent' }) === 0,
  );
  if (!place || duplicate) {
    placeInput.setCustomValidity(
      duplicate ? 'Dieser Treffpunkt ist zu dieser Uhrzeit bereits angelegt.' : 'Bitte einen Ort eingeben.',
    );
    placeInput.reportValidity();
    return;
  }
  const existing = points.find((p) => p.id === id);
  if (existing) Object.assign(existing, { place, time });
  else points.push({ id, place, time });
  const selected = new Set(new FormData(form).getAll('group'));
  for (const group of groups) setMeetingAssignment(group, id, selected.has(String(group.id)));
  normalizeMeetingPoints();
  saveToStorage();
  renderMeetingSettings();
  renderGroups();
}

async function deleteMeetingPoint(id) {
  const point = appSettings.meetingPoints.find((p) => p.id === id);
  if (!point) return;
  const ok = await askConfirm(
    'Treffpunkt löschen?',
    `„${point.place}“ um ${point.time} Uhr aus den Einstellungen und allen Gruppen entfernen?`,
    'Löschen',
  );
  if (!ok) return;
  appSettings.meetingPoints = appSettings.meetingPoints.filter((p) => p.id !== id);
  normalizeMeetingPoints();
  saveToStorage();
  renderMeetingSettings(document.getElementById('meetingPointForm').dataset.pointId === id);
  renderGroups();
}

function meetingPointHtml(point) {
  return `<time>${escapeHtml(point.time)} Uhr</time> ${escapeHtml(point.place)}`;
}

function meetingSummaryHtml(group) {
  const points = appSettings.meetingPoints.filter((p) => group.meetingPointIds.includes(p.id));
  if (!points.length) return '';
  return `<div class="meeting-summary"><strong>Treffpunkte</strong>
                ${points.map((point) => `<div>${meetingPointHtml(point)}</div>`).join('')}
            </div>`;
}

function groupMeetingEditorHtml(group) {
  if (!appSettings.meetingPoints.length) return '';
  const choices = appSettings.meetingPoints.map(
    (point) => `
                <label><input type="checkbox" value="${escapeHtml(point.id)}"
                    ${group.meetingPointIds.includes(point.id) ? 'checked' : ''} onchange="toggleGroupMeeting(this)">
                    <span>${meetingPointHtml(point)}</span></label>`,
  );
  return `<div class="group-meetings">
                <div class="assigned-meetings">${meetingSummaryHtml(group)}</div>
                <details><summary>Treffpunkte zuweisen</summary>
                    <div class="meeting-choices">${choices.join('')}</div>
                </details>
            </div>`;
}

function toggleGroupMeeting(input) {
  const card = input.closest('.group-card');
  const group = groups.find((g) => String(g.id) === card.dataset.groupId);
  if (!group) return;
  setMeetingAssignment(group, input.value, input.checked);
  card.querySelector('.assigned-meetings').innerHTML = meetingSummaryHtml(group);
  saveToStorage();
}

function applyGlobalSettings() {
  const intervalInput = document.getElementById('settingsKleiderAbstand');
  const interval = Number(intervalInput.value);
  if (!intervalInput.reportValidity()) return;
  if (!Number.isSafeInteger(interval)) {
    showToast('Bitte gib einen gültigen Minutenabstand ein.', '#e74c3c');
    return;
  }
  const startTime = document.getElementById('settingsKleiderZeit').value;
  if (interval > 0 && !startTime) {
    showToast('Bitte gib eine Startzeit für die Kleiderausgabe ein.', '#e74c3c');
    return;
  }
  ensureAppSettings();
  appSettings.kirche = document.getElementById('settingsKirche')?.value.trim() || '';
  appSettings.kleiderDatum = document.getElementById('settingsKleiderDatum')?.value || '';
  appSettings.kleiderZeit = startTime;
  appSettings.kleiderAbstand = interval;
  appSettings.gdDatum = document.getElementById('settingsGdDatum')?.value || '';
  appSettings.gdZeit = document.getElementById('settingsGdZeit')?.value || '';
  appSettings.streetPostcode = document.getElementById('settingsStreetPostcode')?.value.trim() || '';
  appSettings.streetCity = document.getElementById('settingsStreetCity')?.value.trim() || '';
  appSettings.streetSearchRadius =
    parseInt(document.getElementById('streetSearchRadius')?.value || '1400', 10) || 1400;
  appSettings.houseEnabled = document.getElementById('settingsHouseEnabled')?.checked !== false;
  ensureAppSettings();
  groups.forEach((g) => {
    ensureGroupExtraFields(g);
    g.extra.kleiderDatum = appSettings.kleiderDatum;
    g.extra.kleiderZeit = appSettings.kleiderZeit;
    delete g.extra.kleiderTerminManuell;
    g.extra.gdDatum = appSettings.gdDatum;
    g.extra.gdZeit = appSettings.gdZeit;
  });
  saveToStorage();
  renderGroups();
  updateHouseFeatureVisibility();
  renderSettings();
  renderPrintCenter();
  showToast('Zentrale Angaben gespeichert und auf alle Gruppen angewendet!');
}

function updateHouseFeatureVisibility() {
  ensureAppSettings();
  const enabled = appSettings.houseEnabled !== false;
  const nav = document.getElementById('housesNavTab');
  if (nav) nav.hidden = !enabled;
  const printCard = document.getElementById('printHouseCard');
  const printSection = document.getElementById('printHouseAssignmentSection');
  if (printCard) printCard.hidden = !enabled;
  if (printSection) printSection.hidden = !enabled;
  const housesTab = document.getElementById('houses-tab');
  if (!enabled && housesTab?.classList.contains('active')) activateTab('groups-tab');
}

function streetSort(a, b) {
  return (a.name || '').localeCompare(b.name || '', 'de', { sensitivity: 'base', numeric: true });
}

function renderStreetMasterList() {
  ensureAppSettings();
  const el = document.getElementById('streetMasterList');
  if (!el) return;
  const streets = [...appSettings.streets].sort(streetSort);
  if (!streets.length) {
    el.innerHTML = '<div class="street-list-empty">Noch keine Straßen hinterlegt.</div>';
    renderStreetSelectors();
    return;
  }
  el.innerHTML = streets
    .map((street) => {
      const used = groups.reduce((count, g) => {
        ensureGroupStreetAssignments(g);
        return count + g.streetAssignments.filter((a) => a.streetId === street.id).length;
      }, 0);
      const meta = [street.postcode, street.city, street.source === 'osm' ? 'OpenStreetMap' : 'manuell']
        .filter(Boolean)
        .join(' · ');
      return `<div class="street-master-item selectable"><input class="street-master-check" type="checkbox" value="${street.id}" aria-label="${escapeHtml(street.name)} markieren"><div class="street-master-main"><div class="street-master-name">${escapeHtml(street.name)}</div><div class="street-master-meta">${escapeHtml(meta)}${used ? ` · ${used}× zugeordnet` : ''}</div></div><button type="button" class="btn-icon btn-delete" title="Straße löschen" onclick="deleteStreetMaster('${street.id}')">${svg('trash-2')}</button></div>`;
    })
    .join('');
  renderStreetSelectors();
}

function setStreetMasterSelection(checked) {
  document.querySelectorAll('.street-master-check').forEach((cb) => (cb.checked = !!checked));
}

async function deleteSelectedStreetMasters() {
  const ids = [...document.querySelectorAll('.street-master-check:checked')].map((cb) => cb.value);
  if (!ids.length) {
    showToast('Bitte zuerst Straßen markieren.', '#e67e22');
    return;
  }
  const selected = appSettings.streets.filter((s) => ids.includes(s.id));
  const assignments = groups.reduce((sum, g) => {
    ensureGroupStreetAssignments(g);
    return sum + g.streetAssignments.filter((a) => ids.includes(a.streetId)).length;
  }, 0);
  const text = `${selected.length} markierte Straße${selected.length === 1 ? '' : 'n'} löschen?${assignments ? ` Dabei werden auch ${assignments} Gruppenzuordnung${assignments === 1 ? '' : 'en'} entfernt.` : ''}`;
  const ok = await askConfirm('Straßen gesammelt löschen?', text, 'Markierte löschen');
  if (!ok) return;
  const idSet = new Set(ids);
  appSettings.streets = appSettings.streets.filter((s) => !idSet.has(s.id));
  groups.forEach((g) => {
    ensureGroupStreetAssignments(g);
    g.streetAssignments = g.streetAssignments.filter((a) => !idSet.has(a.streetId));
  });
  saveToStorage();
  renderStreetMasterList();
  renderStreetAssignments();
  renderGroups();
  updateNavCounts();
  showToast(`${selected.length} Straße${selected.length === 1 ? '' : 'n'} gelöscht.`);
}

function addManualStreet() {
  ensureAppSettings();
  const input = document.getElementById('manualStreetName');
  const name = (input?.value || '').trim();
  if (!name) {
    showToast('Bitte einen Straßennamen eingeben.', '#e74c3c');
    return;
  }
  if (
    appSettings.streets.some((s) => s.name.trim().localeCompare(name, 'de', { sensitivity: 'base' }) === 0)
  ) {
    showToast('Diese Straße ist bereits vorhanden.', '#e67e22');
    return;
  }
  appSettings.streetPostcode =
    document.getElementById('settingsStreetPostcode')?.value.trim() || appSettings.streetPostcode || '';
  appSettings.streetCity =
    document.getElementById('settingsStreetCity')?.value.trim() || appSettings.streetCity || '';
  appSettings.streets.push({
    id: makeId('street'),
    name,
    postcode: appSettings.streetPostcode,
    city: appSettings.streetCity,
    source: 'manual',
  });
  if (input) input.value = '';
  saveToStorage();
  renderStreetMasterList();
  renderStreetAssignments();
  updateNavCounts();
  showToast('Straße hinzugefügt!');
}

async function deleteStreetMaster(streetId) {
  ensureAppSettings();
  const street = appSettings.streets.find((s) => s.id === streetId);
  if (!street) return;
  const used = groups.reduce((count, g) => {
    ensureGroupStreetAssignments(g);
    return count + g.streetAssignments.filter((a) => a.streetId === streetId).length;
  }, 0);
  const text = used
    ? `„${street.name}“ ist ${used}× einer Gruppe zugeordnet. Beim Löschen werden diese Zuordnungen ebenfalls entfernt.`
    : `Straße „${street.name}“ dauerhaft aus den Stammdaten löschen?`;
  const ok = await askConfirm('Straße löschen?', text, 'Löschen');
  if (!ok) return;
  appSettings.streets = appSettings.streets.filter((s) => s.id !== streetId);
  groups.forEach((g) => {
    ensureGroupStreetAssignments(g);
    g.streetAssignments = g.streetAssignments.filter((a) => a.streetId !== streetId);
  });
  saveToStorage();
  renderStreetMasterList();
  renderStreetAssignments();
  renderGroups();
  updateNavCounts();
  showToast('Straße gelöscht!');
}

function openStreetSettings() {
  ensureAppSettings();
  openSettings('streetSettingsCard');
  setTimeout(() => {
    const target = document.getElementById('streetLookupButton');
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (appSettings.streetPostcode && appSettings.streetCity) {
      lookupStreetsFromOSM();
    } else {
      document.getElementById('settingsStreetPostcode')?.focus();
      showToast('Bitte zuerst PLZ und Ort für den Straßenabruf eintragen.', '#e67e22');
    }
  }, 80);
}

let streetLookupResults = [];

async function lookupStreetsFromOSM() {
  const postcode = (document.getElementById('settingsStreetPostcode')?.value || '').trim();
  const city = (document.getElementById('settingsStreetCity')?.value || '').trim();
  const radius =
    parseInt(
      document.getElementById('streetSearchRadius')?.value || appSettings.streetSearchRadius || '1400',
      10,
    ) || 1400;
  const status = document.getElementById('streetLookupStatus');
  const button = document.getElementById('streetLookupButton');
  if (!postcode || !city) {
    showToast('Bitte PLZ und Ort angeben.', '#e74c3c');
    return;
  }
  appSettings.streetSearchRadius = radius;
  if (status) status.textContent = `Straßen werden im Umkreis von ${radius} m gesucht…`;
  if (button) button.disabled = true;
  try {
    const response = await fetch(
      `/api/streets?postcode=${encodeURIComponent(postcode)}&city=${encodeURIComponent(city)}&radius=${radius}`,
      { cache: 'no-store' },
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Straßenabruf fehlgeschlagen');
    const existing = new Set(appSettings.streets.map((s) => s.name.trim().toLocaleLowerCase('de')));
    streetLookupResults = (Array.isArray(data.streets) ? data.streets : [])
      .map((name) => ({
        name: String(name).trim(),
        selected: !existing.has(String(name).trim().toLocaleLowerCase('de')),
        existing: existing.has(String(name).trim().toLocaleLowerCase('de')),
      }))
      .filter((x) => x.name);
    if (!streetLookupResults.length) {
      if (status) status.textContent = 'Für diesen Suchradius wurden keine benannten Straßen gefunden.';
      renderStreetLookupPreview();
      return;
    }
    appSettings.streetPostcode = postcode;
    appSettings.streetCity = city;
    const freshCount = streetLookupResults.filter((x) => !x.existing).length;
    if (status)
      status.textContent = `${streetLookupResults.length} Treffer · ${freshCount} noch nicht vorhanden · ${data.displayName || `${postcode} ${city}`} · ${data.searchMode || `${radius} m`}. Bitte Treffer prüfen und auswählen.`;
    renderStreetLookupPreview();
  } catch (err) {
    console.error(err);
    streetLookupResults = [];
    renderStreetLookupPreview();
    if (status) status.textContent = err.message || 'Straßenabruf fehlgeschlagen.';
    showToast(err.message || 'Straßen konnten nicht geladen werden.', '#e74c3c');
  } finally {
    if (button) button.disabled = false;
  }
}

function renderStreetLookupPreview() {
  const box = document.getElementById('streetLookupPreview');
  const list = document.getElementById('streetLookupPreviewList');
  if (!box || !list) return;
  if (!streetLookupResults.length) {
    box.classList.remove('show');
    list.innerHTML = '';
    return;
  }
  box.classList.add('show');
  const term = (document.getElementById('streetPreviewFilter')?.value || '').trim().toLowerCase();
  const rows = streetLookupResults
    .map((x, index) => ({ x, index }))
    .filter(({ x }) => !term || x.name.toLowerCase().includes(term));
  list.innerHTML =
    rows
      .map(
        ({ x, index }) =>
          `<label class="street-preview-item"><input type="checkbox" ${x.selected ? 'checked' : ''} ${x.existing ? 'disabled' : ''} onchange="setStreetLookupResultSelected(${index},this.checked)"><span>${escapeHtml(x.name)}${x.existing ? ' <small>(bereits vorhanden)</small>' : ''}</span></label>`,
      )
      .join('') || '<div class="street-list-empty">Keine Treffer für diesen Filter.</div>';
}

function setStreetLookupResultSelected(index, checked) {
  const row = streetLookupResults[index];
  if (row && !row.existing) row.selected = !!checked;
}

function setStreetPreviewSelection(checked) {
  streetLookupResults.forEach((x) => {
    if (!x.existing) x.selected = !!checked;
  });
  renderStreetLookupPreview();
}

async function importSelectedStreetResults() {
  const postcode = (document.getElementById('settingsStreetPostcode')?.value || '').trim();
  const city = (document.getElementById('settingsStreetCity')?.value || '').trim();
  const selected = streetLookupResults.filter((x) => x.selected && !x.existing);
  if (!selected.length) {
    showToast('Bitte mindestens eine neue Straße markieren.', '#e67e22');
    return;
  }
  const ok = await askConfirm(
    'Straßen übernehmen?',
    `${selected.length} ausgewählte Straße${selected.length === 1 ? '' : 'n'} in die Stammdaten übernehmen?`,
    'Übernehmen',
  );
  if (!ok) return;
  selected.forEach((x) =>
    appSettings.streets.push({ id: makeId('street'), name: x.name, postcode, city, source: 'osm' }),
  );
  saveToStorage();
  renderStreetMasterList();
  renderStreetAssignments();
  updateNavCounts();
  const existing = new Set(appSettings.streets.map((s) => s.name.trim().toLocaleLowerCase('de')));
  streetLookupResults.forEach((x) => {
    x.existing = existing.has(x.name.toLocaleLowerCase('de'));
    x.selected = false;
  });
  renderStreetLookupPreview();
  showToast(`${selected.length} Straße${selected.length === 1 ? '' : 'n'} übernommen.`);
}

function renderStreetSelectors() {
  ensureAppSettings();
  const groupSelect = document.getElementById('streetAssignGroup');
  const streetSelect = document.getElementById('streetAssignStreet');
  if (groupSelect) {
    const current = groupSelect.value;
    groupSelect.innerHTML = groups.length
      ? [...groups]
          .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'de', { numeric: true }))
          .map((g) => `<option value="${g.id}">${escapeHtml(g.name)}</option>`)
          .join('')
      : '<option value="">Keine Gruppen vorhanden</option>';
    if ([...groupSelect.options].some((o) => o.value === current)) groupSelect.value = current;
  }
  if (streetSelect) {
    const current = streetSelect.value;
    const streets = [...appSettings.streets].sort(streetSort);
    streetSelect.innerHTML = streets.length
      ? streets.map((street) => `<option value="${street.id}">${escapeHtml(street.name)}</option>`).join('')
      : '<option value="">Keine Straßen hinterlegt</option>';
    if ([...streetSelect.options].some((o) => o.value === current)) streetSelect.value = current;
  }
}

function addStreetAssignment() {
  ensureAppSettings();
  const groupId = document.getElementById('streetAssignGroup')?.value || '';
  const streetId = document.getElementById('streetAssignStreet')?.value || '';
  const sectionEl = document.getElementById('streetAssignSection');
  const section = (sectionEl?.value || '').trim();
  const group = groups.find((g) => g.id === groupId);
  const street = appSettings.streets.find((s) => s.id === streetId);
  if (!group || !street) {
    showToast('Bitte Gruppe und Straße auswählen.', '#e74c3c');
    return;
  }
  ensureGroupStreetAssignments(group);
  const duplicate = group.streetAssignments.some(
    (a) =>
      a.streetId === streetId &&
      (a.section || '').trim().toLocaleLowerCase('de') === section.toLocaleLowerCase('de'),
  );
  if (duplicate) {
    showToast('Diese Straßen-Zuordnung ist bereits vorhanden.', '#e67e22');
    return;
  }
  group.streetAssignments.push({ id: makeId('route'), streetId, streetName: street.name, section });
  if (sectionEl) sectionEl.value = '';
  saveToStorage();
  renderStreetAssignments();
  renderGroups();
  showToast('Straße der Gruppe zugeordnet!');
}

async function removeStreetAssignment(groupId, assignmentId) {
  const group = groups.find((g) => g.id === groupId);
  if (!group) return;
  ensureGroupStreetAssignments(group);
  const assignment = group.streetAssignments.find((a) => a.id === assignmentId);
  if (!assignment) return;
  const ok = await askConfirm(
    'Straßenzuordnung entfernen?',
    `„${assignment.streetName || 'Straße'}“ aus ${group.name} entfernen?`,
    'Entfernen',
  );
  if (!ok) return;
  group.streetAssignments = group.streetAssignments.filter((a) => a.id !== assignmentId);
  saveToStorage();
  renderStreetAssignments();
  renderGroups();
  showToast('Straßenzuordnung entfernt!');
}

function groupStreetSummaryHtml(group) {
  ensureGroupStreetAssignments(group);
  if (!group.streetAssignments.length) return '<span>Noch keine Straßen zugeordnet.</span>';
  const sorted = [...group.streetAssignments].sort((a, b) =>
    (a.streetName || '').localeCompare(b.streetName || '', 'de', { numeric: true }),
  );
  return `<div class="street-chip-wrap">${sorted.map((a) => `<span class="street-chip">${escapeHtml(a.streetName || 'Straße')}${a.section ? ` <small>· ${escapeHtml(a.section)}</small>` : ''}</span>`).join('')}</div>`;
}

function groupStreetSummaryPlain(group) {
  ensureGroupStreetAssignments(group);
  return [...group.streetAssignments]
    .sort((a, b) => (a.streetName || '').localeCompare(b.streetName || '', 'de', { numeric: true }))
    .map((a) => `${a.streetName || 'Straße'}${a.section ? ` (${a.section})` : ''}`)
    .join('; ');
}

let editingStreetGroupId = null;

function openGroupStreetEditor(groupId) {
  ensureAppSettings();
  const group = groups.find((g) => g.id === groupId);
  if (!group) return;
  editingStreetGroupId = groupId;
  ensureGroupStreetAssignments(group);
  const title = document.getElementById('streetEditTitle');
  if (title) title.textContent = `Straßen bearbeiten – ${group.name}`;
  const select = document.getElementById('streetEditStreet');
  if (select)
    select.innerHTML = appSettings.streets.length
      ? [...appSettings.streets]
          .sort(streetSort)
          .map((st) => `<option value="${st.id}">${escapeHtml(st.name)}</option>`)
          .join('')
      : '<option value="">Keine Straßen hinterlegt</option>';
  const section = document.getElementById('streetEditSection');
  if (section) section.value = '';
  renderGroupStreetEditorList();
  document.getElementById('streetEditModal')?.classList.add('active');
}

function closeGroupStreetEditor() {
  document.getElementById('streetEditModal')?.classList.remove('active');
  editingStreetGroupId = null;
}

function renderGroupStreetEditorList() {
  const group = groups.find((g) => g.id === editingStreetGroupId);
  const el = document.getElementById('streetEditList');
  if (!el || !group) return;
  ensureGroupStreetAssignments(group);
  if (!group.streetAssignments.length) {
    el.innerHTML = '<div class="street-list-empty">Noch keine Straßen zugeordnet.</div>';
    return;
  }
  el.innerHTML = [...group.streetAssignments]
    .sort((a, b) => (a.streetName || '').localeCompare(b.streetName || '', 'de', { numeric: true }))
    .map(
      (a) =>
        `<div class="street-edit-row"><div><strong>${escapeHtml(a.streetName || 'Straße')}</strong>${a.section ? `<div class="street-master-meta">${escapeHtml(a.section)}</div>` : ''}</div><button type="button" class="btn-icon btn-delete" title="Zuordnung entfernen" onclick="removeStreetFromGroupEditor('${a.id}')">${svg('trash-2')}</button></div>`,
    )
    .join('');
}

function addStreetFromGroupEditor() {
  const group = groups.find((g) => g.id === editingStreetGroupId);
  const streetId = document.getElementById('streetEditStreet')?.value || '';
  const street = appSettings.streets.find((s) => s.id === streetId);
  const sectionEl = document.getElementById('streetEditSection');
  const section = (sectionEl?.value || '').trim();
  if (!group || !street) {
    showToast('Bitte Straße auswählen.', '#e74c3c');
    return;
  }
  ensureGroupStreetAssignments(group);
  if (
    group.streetAssignments.some(
      (a) =>
        a.streetId === streetId &&
        (a.section || '').trim().toLocaleLowerCase('de') === section.toLocaleLowerCase('de'),
    )
  ) {
    showToast('Diese Straßen-Zuordnung ist bereits vorhanden.', '#e67e22');
    return;
  }
  group.streetAssignments.push({ id: makeId('route'), streetId, streetName: street.name, section });
  if (sectionEl) sectionEl.value = '';
  saveToStorage();
  renderGroupStreetEditorList();
  renderGroups();
  renderStreetAssignments();
  showToast('Straße hinzugefügt!');
}

async function removeStreetFromGroupEditor(assignmentId) {
  const group = groups.find((g) => g.id === editingStreetGroupId);
  if (!group) return;
  const assignment = group.streetAssignments.find((a) => a.id === assignmentId);
  if (!assignment) return;
  const ok = await askConfirm(
    'Straßenzuordnung entfernen?',
    `„${assignment.streetName || 'Straße'}“ aus ${group.name} entfernen?`,
    'Entfernen',
  );
  if (!ok) return;
  group.streetAssignments = group.streetAssignments.filter((a) => a.id !== assignmentId);
  saveToStorage();
  renderGroupStreetEditorList();
  renderGroups();
  renderStreetAssignments();
}

function renderStreetAssignments() {
  ensureAppSettings();
  renderStreetSelectors();
  const el = document.getElementById('streetAssignmentTable');
  if (!el) return;
  const term = (document.getElementById('searchStreetAssignments')?.value || '').trim().toLowerCase();
  const rows = [];
  groups.forEach((group) => {
    ensureGroupStreetAssignments(group);
    group.streetAssignments.forEach((a) => rows.push({ group, assignment: a }));
  });
  const filtered = rows
    .filter(
      ({ group, assignment }) =>
        !term || `${group.name} ${assignment.streetName} ${assignment.section}`.toLowerCase().includes(term),
    )
    .sort(
      (a, b) =>
        (a.group.name || '').localeCompare(b.group.name || '', 'de', { numeric: true }) ||
        (a.assignment.streetName || '').localeCompare(b.assignment.streetName || '', 'de', { numeric: true }),
    );
  if (!filtered.length) {
    el.innerHTML = `<div class="schedule-empty">${rows.length ? 'Keine passenden Straßenzuordnungen gefunden.' : 'Noch keine Straßen einer Gruppe zugeordnet.'}</div>`;
    return;
  }
  el.innerHTML = `<table class="group-table"><thead><tr><th>Gruppe</th><th>Straße</th><th>Teilstück / Bereich</th><th></th></tr></thead><tbody>${filtered.map(({ group, assignment }) => `<tr><td><strong>${escapeHtml(group.name)}</strong></td><td>${escapeHtml(assignment.streetName || '-')}</td><td>${escapeHtml(assignment.section || 'gesamte Straße')}</td><td><div class="row-actions"><button type="button" class="btn-icon btn-delete" title="Zuordnung entfernen" onclick="removeStreetAssignment('${group.id}','${assignment.id}')">${svg('trash-2')}</button></div></td></tr>`).join('')}</tbody></table>`;
}

// ================= HAUSANMELDUNGEN =================
let editingHouseId = null;
let houseMap = null;
let houseMapMarkers = [];

function houseRows() {
  ensureAppSettings();
  return appSettings.houseRegistrations;
}

function switchHousePanel(panelId, button) {
  document
    .querySelectorAll('#houses-tab .house-panel')
    .forEach((p) => p.classList.toggle('active', p.id === panelId));
  document
    .querySelectorAll('#houses-tab .house-subnav button')
    .forEach((b) => b.classList.toggle('active', b === button));
  if (panelId === 'house-list-panel') renderHouseRegistrations();
  if (panelId === 'house-map-panel') setTimeout(renderHouseMap, 80);
  if (panelId === 'house-form-panel')
    if (matchMedia('(pointer:fine)').matches)
      setTimeout(() => document.getElementById('houseVorname')?.focus(), 40);
}

function resetHouseForm() {
  editingHouseId = null;
  ['houseVorname', 'houseNachname', 'houseStrasse', 'houseTelefon', 'houseInfos'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const plz = document.getElementById('housePlz');
  const city = document.getElementById('houseStadt');
  if (plz) plz.value = appSettings.houseDefaultPostcode || appSettings.streetPostcode || '';
  if (city) city.value = appSettings.houseDefaultCity || appSettings.streetCity || '';
  const title = document.getElementById('houseFormTitle');
  if (title) title.textContent = 'Neue Hausanmeldung';
  const btn = document.getElementById('houseSaveBtn');
  if (btn) btn.textContent = 'Speichern';
  const status = document.getElementById('houseGeoStatus');
  if (status) status.textContent = '';
}

async function lookupHouseCity() {
  const postcode = (document.getElementById('housePlz')?.value || '').trim();
  const cityEl = document.getElementById('houseStadt');
  if (!postcode || !cityEl || cityEl.value.trim()) return;
  try {
    const r = await fetch(`/api/geocode?postcode=${encodeURIComponent(postcode)}`, { cache: 'no-store' });
    const d = await r.json().catch(() => ({}));
    if (r.ok && d.city) cityEl.value = d.city;
  } catch (_) {}
}

async function geocodeHouseAddress(strasse, plz, stadt) {
  const status = document.getElementById('houseGeoStatus');
  if (status) status.textContent = 'Adresse wird auf der Karte gesucht…';
  try {
    const address = `${strasse}, ${plz} ${stadt}, Deutschland`;
    const r = await fetch(`/api/geocode?address=${encodeURIComponent(address)}`, { cache: 'no-store' });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Adresse konnte nicht gefunden werden');
    if (status) status.textContent = 'Adresse für die Karte gefunden ';
    return { lat: d.lat, lon: d.lon };
  } catch (err) {
    if (status)
      status.textContent =
        'Hinweis: Adresse konnte nicht auf der Karte gefunden werden. Die Anmeldung wird trotzdem gespeichert.';
    return { lat: null, lon: null };
  }
}

async function saveHouseRegistration() {
  ensureAppSettings();
  const vorname = (document.getElementById('houseVorname')?.value || '').trim();
  const nachname = (document.getElementById('houseNachname')?.value || '').trim();
  const strasse = (document.getElementById('houseStrasse')?.value || '').trim();
  const plz = (document.getElementById('housePlz')?.value || '').trim();
  const stadt = (document.getElementById('houseStadt')?.value || '').trim();
  const telefon = (document.getElementById('houseTelefon')?.value || '').trim();
  const infos = (document.getElementById('houseInfos')?.value || '').trim();
  if (!vorname || !nachname || !strasse || !plz || !stadt) {
    showToast('Bitte Vorname, Nachname, Straße, PLZ und Ort ausfüllen.', '#e74c3c');
    return;
  }
  const wasEditing = !!editingHouseId;
  const saveBtn = document.getElementById('houseSaveBtn');
  if (saveBtn) saveBtn.disabled = true;
  const pos = await geocodeHouseAddress(strasse, plz, stadt);
  const existing = editingHouseId
    ? appSettings.houseRegistrations.find((h) => h.id === editingHouseId)
    : null;
  const row = {
    id: editingHouseId || makeId('house'),
    vorname,
    nachname,
    strasse,
    plz,
    stadt,
    telefon,
    infos,
    groupId: existing?.groupId || null,
    lat: pos.lat,
    lon: pos.lon,
    createdAt: existing?.createdAt || new Date().toISOString(),
  };
  if (editingHouseId) {
    const idx = appSettings.houseRegistrations.findIndex((h) => h.id === editingHouseId);
    if (idx >= 0) appSettings.houseRegistrations[idx] = row;
  } else appSettings.houseRegistrations.push(row);
  appSettings.houseDefaultPostcode = plz;
  appSettings.houseDefaultCity = stadt;
  if (saveBtn) saveBtn.disabled = false;
  saveToStorage();
  updateNavCounts();
  renderHouseRegistrations();
  renderHousePrintAssignments();
  resetHouseForm();
  showToast(wasEditing ? 'Hausanmeldung aktualisiert!' : 'Hausanmeldung gespeichert!');
  editingHouseId = null;
}

function editHouseRegistration(id) {
  const h = houseRows().find((x) => x.id === id);
  if (!h) return;
  editingHouseId = id;
  const map = {
    houseVorname: h.vorname,
    houseNachname: h.nachname,
    houseStrasse: h.strasse,
    housePlz: h.plz,
    houseStadt: h.stadt,
    houseTelefon: h.telefon,
    houseInfos: h.infos,
  };
  Object.entries(map).forEach(([id, value]) => {
    const el = document.getElementById(id);
    if (el) el.value = value || '';
  });
  const title = document.getElementById('houseFormTitle');
  if (title) title.textContent = 'Hausanmeldung bearbeiten';
  const btn = document.getElementById('houseSaveBtn');
  if (btn) btn.textContent = 'Aktualisieren';
  const panelBtn = document.querySelector(
    '#houses-tab .house-subnav button[data-house-panel="house-form-panel"]',
  );
  switchHousePanel('house-form-panel', panelBtn);
}

async function deleteHouseRegistration(id) {
  const h = houseRows().find((x) => x.id === id);
  if (!h) return;
  const ok = await askConfirm(
    'Hausanmeldung löschen?',
    `Hausanmeldung von ${h.vorname} ${h.nachname}, ${h.strasse}, wirklich löschen?`,
    'Löschen',
  );
  if (!ok) return;
  appSettings.houseRegistrations = appSettings.houseRegistrations.filter((x) => x.id !== id);
  saveToStorage();
  renderHouseRegistrations();
  renderHousePrintAssignments();
  updateNavCounts();
  renderHouseMap();
  showToast('Hausanmeldung gelöscht!');
}

function renderHouseRegistrations() {
  ensureAppSettings();
  const el = document.getElementById('houseList');
  const meta = document.getElementById('houseListMeta');
  if (!el) return;
  const term = (document.getElementById('houseSearch')?.value || '').trim().toLowerCase();
  const all = [...appSettings.houseRegistrations].sort(
    (a, b) =>
      (a.nachname || '').localeCompare(b.nachname || '', 'de', { numeric: true }) ||
      (a.vorname || '').localeCompare(b.vorname || '', 'de'),
  );
  const rows = all.filter(
    (h) =>
      !term ||
      `${h.nachname} ${h.vorname} ${h.strasse} ${h.plz} ${h.stadt} ${h.telefon} ${h.infos}`
        .toLowerCase()
        .includes(term),
  );
  if (meta) meta.textContent = `${rows.length} von ${all.length} Hausanmeldungen`;
  if (!rows.length) {
    el.innerHTML = `<div class="schedule-empty">${all.length ? 'Keine passenden Hausanmeldungen gefunden.' : 'Noch keine Hausanmeldungen erfasst.'}</div>`;
    return;
  }
  el.innerHTML = `<table class="group-table"><thead><tr><th>Nachname</th><th>Vorname</th><th>Adresse</th><th>Gruppe</th><th>Telefon</th><th>Infos</th><th>Karte</th><th></th></tr></thead><tbody>${rows.map((h) => `<tr><td><strong>${escapeHtml(h.nachname)}</strong></td><td>${escapeHtml(h.vorname)}</td><td>${escapeHtml(h.strasse)}<br><small>${escapeHtml(h.plz)} ${escapeHtml(h.stadt)}</small></td><td>${h.groupId ? escapeHtml(groups.find((g) => g.id === h.groupId)?.name || 'Nicht zugewiesen') : '<span class="status-pill">Nicht zugewiesen</span>'}</td><td>${escapeHtml(h.telefon || '-')}</td><td>${escapeHtml(h.infos || '-')}</td><td>${h.lat && h.lon ? svg('map-pin') : '–'}</td><td><div class="row-actions"><button type="button" class="btn-icon btn-edit" title="Bearbeiten" onclick="editHouseRegistration('${h.id}')">${svg('pencil')}</button><button type="button" class="btn-icon btn-delete" title="Löschen" onclick="deleteHouseRegistration('${h.id}')">${svg('trash-2')}</button></div></td></tr>`).join('')}</tbody></table>`;
}

function ensureHouseMap() {
  if (houseMap || typeof L === 'undefined') return;
  houseMap = L.map('houseMap').setView([48.34, 7.87], 12);
  L.tileLayer('/api/map/tiles/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap-Mitwirkende',
  }).addTo(houseMap);
}

function renderHouseMap() {
  if (!document.getElementById('houseMap')) return;
  ensureHouseMap();
  if (!houseMap) return;
  houseMapMarkers.forEach((m) => m.remove());
  houseMapMarkers = [];
  const points = [];
  houseRows().forEach((h) => {
    const lat = Number(h.lat),
      lon = Number(h.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    const icon = L.divIcon({
      className: '',
      html: '<div class="house-marker-star">' + svg('star') + '</div>',
      iconSize: [28, 28],
      iconAnchor: [14, 28],
    });
    const m = L.marker([lat, lon], { icon })
      .addTo(houseMap)
      .bindPopup(
        `<strong>${escapeHtml(h.vorname)} ${escapeHtml(h.nachname)}</strong><br>${escapeHtml(h.strasse)}<br>${escapeHtml(h.plz)} ${escapeHtml(h.stadt)}${h.telefon ? `<br>${escapeHtml(h.telefon)}` : ''}`,
      );
    houseMapMarkers.push(m);
    points.push([lat, lon]);
  });
  if (points.length === 1) houseMap.setView(points[0], 16);
  else if (points.length > 1) houseMap.fitBounds(points, { padding: [30, 30] });
  setTimeout(() => houseMap.invalidateSize(), 50);
}

function csvField(v) {
  const s = String(v ?? '');
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function exportHouseCSV() {
  const rows = houseRows();
  const lines = [
    'Nachname;Vorname;Straße;PLZ;Stadt;Telefon;Infos',
    ...rows.map((h) =>
      [h.nachname, h.vorname, h.strasse, h.plz, h.stadt, h.telefon, h.infos].map(csvField).join(';'),
    ),
  ];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
  a.download = `hausanmeldungen_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
function parseCsvLine(line) {
  const out = [];
  let cur = '',
    q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (q && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else q = !q;
    } else if (c === ';' && !q) {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out;
}
async function importHouseCSV(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const text = await file.text();
  const lines = text
    .replace(/^\uFEFF/, '')
    .replace(/\r/g, '')
    .split('\n')
    .filter(Boolean);
  if (lines.length < 2) {
    showToast('CSV enthält keine Daten.', '#e74c3c');
    event.target.value = '';
    return;
  }
  const ok = await askConfirm(
    'Hausanmeldungen importieren?',
    `${lines.length - 1} CSV-Zeilen einlesen? Bereits vorhandene identische Anschriften werden übersprungen.`,
    'Importieren',
  );
  if (!ok) {
    event.target.value = '';
    return;
  }
  let added = 0;
  for (const line of lines.slice(1)) {
    const [nachname = '', vorname = '', strasse = '', plz = '', stadt = '', telefon = '', infos = ''] =
      parseCsvLine(line).map((x) => x.trim());
    if (!nachname || !strasse) continue;
    if (
      appSettings.houseRegistrations.some(
        (h) =>
          h.nachname.toLowerCase() === nachname.toLowerCase() &&
          h.strasse.toLowerCase() === strasse.toLowerCase() &&
          h.plz === plz,
      )
    )
      continue;
    appSettings.houseRegistrations.push({
      id: makeId('house'),
      nachname,
      vorname,
      strasse,
      plz,
      stadt,
      telefon,
      infos,
      groupId: null,
      lat: null,
      lon: null,
      createdAt: new Date().toISOString(),
    });
    added++;
  }
  saveToStorage();
  renderHouseRegistrations();
  updateNavCounts();
  event.target.value = '';
  showToast(`${added} Hausanmeldungen importiert. Adressen können beim Bearbeiten geocodiert werden.`);
}
async function importLegacyHouseBackup(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (!Array.isArray(parsed))
      throw new Error('Das alte Backup muss eine Liste von Hausanmeldungen enthalten.');
    const ok = await askConfirm(
      'Altes Hausanmeldungs-Backup importieren?',
      `${parsed.length} Einträge aus der bisherigen Hausanmeldungs-Verwaltung übernehmen? Doppelte Anschriften werden übersprungen.`,
      'Importieren',
    );
    if (!ok) {
      event.target.value = '';
      return;
    }
    let added = 0;
    parsed.forEach((d) => {
      const nachname = String(d.nachname || '').trim(),
        strasse = String(d.strasse || '').trim(),
        plz = String(d.plz || '').trim();
      if (!nachname || !strasse) return;
      if (
        appSettings.houseRegistrations.some(
          (h) =>
            h.nachname.toLowerCase() === nachname.toLowerCase() &&
            h.strasse.toLowerCase() === strasse.toLowerCase() &&
            h.plz === plz,
        )
      )
        return;
      appSettings.houseRegistrations.push({
        id: makeId('house'),
        vorname: String(d.vorname || '').trim(),
        nachname,
        strasse,
        plz,
        stadt: String(d.stadt || '').trim(),
        telefon: String(d.telefon || '').trim(),
        infos: String(d.infos || '').trim(),
        groupId: d.groupId || null,
        lat: d.lat ?? null,
        lon: d.lon ?? null,
        createdAt: new Date().toISOString(),
      });
      added++;
    });
    saveToStorage();
    renderHouseRegistrations();
    updateNavCounts();
    renderHouseMap();
    showToast(`${added} Hausanmeldungen aus dem alten Backup übernommen.`);
  } catch (err) {
    showToast(err.message || 'Backup konnte nicht importiert werden.', '#e74c3c');
  }
  event.target.value = '';
}

function printHouseRegistrations() {
  const rows = [...houseRows()].sort((a, b) => (a.nachname || '').localeCompare(b.nachname || '', 'de'));
  if (!rows.length) {
    showToast('Keine Hausanmeldungen vorhanden.', '#e74c3c');
    return;
  }
  const w = window.open();
  w.document.write(
    `<html><head><title>Hausanmeldungen</title><style>body{font-family:Arial;padding:20px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #bbb;padding:7px;text-align:left}th{background:#2d5f7a;color:#fff}</style></head><body><h1>Hausanmeldungen</h1><table><thead><tr><th>Name</th><th>Adresse</th><th>Telefon</th><th>Infos</th></tr></thead><tbody>${rows.map((h) => `<tr><td>${escapeHtml(h.vorname)} ${escapeHtml(h.nachname)}</td><td>${escapeHtml(h.strasse)}, ${escapeHtml(h.plz)} ${escapeHtml(h.stadt)}</td><td>${escapeHtml(h.telefon || '-')}</td><td>${escapeHtml(h.infos || '-')}</td></tr>`).join('')}</tbody></table></body></html>`,
  );
  w.document.close();
  w.print();
}

function houseGroupOptions(selectedId = '') {
  const sorted = [...groups].sort((a, b) =>
    (a.name || '').localeCompare(b.name || '', 'de', { numeric: true }),
  );
  return `<option value="">Nicht zugewiesen</option>${sorted.map((g) => `<option value="${g.id}" ${g.id === selectedId ? 'selected' : ''}>${escapeHtml(g.name)}</option>`).join('')}`;
}

function assignHouseToGroup(houseId, groupId) {
  const h = houseRows().find((x) => x.id === houseId);
  if (!h) return;
  h.groupId = groupId || null;
  saveToStorage();
  renderHousePrintAssignments();
  renderHouseRegistrations();
  showToast(h.groupId ? 'Hausanmeldung zugewiesen!' : 'Hausanmeldung ist wieder nicht zugewiesen.');
}

function renderHousePrintAssignments() {
  ensureAppSettings();
  const el = document.getElementById('housePrintAssignments');
  if (!el) return;
  if (appSettings.houseEnabled === false) {
    el.innerHTML = '<div class="schedule-empty">Hausanmeldungen sind in den Einstellungen deaktiviert.</div>';
    return;
  }
  const term = (document.getElementById('houseAssignSearch')?.value || '').trim().toLowerCase();
  const rows = [...houseRows()]
    .filter(
      (h) =>
        document.getElementById('houseAssignmentFilter').value !== 'open' ||
        !groups.some((g) => g.id === h.groupId),
    )
    .filter(
      (h) =>
        !term ||
        `${h.nachname} ${h.vorname} ${h.strasse} ${h.plz} ${h.stadt} ${groups.find((g) => g.id === h.groupId)?.name || ''}`
          .toLowerCase()
          .includes(term),
    )
    .sort(
      (a, b) =>
        (a.strasse || '').localeCompare(b.strasse || '', 'de', { numeric: true }) ||
        (a.nachname || '').localeCompare(b.nachname || '', 'de'),
    );
  if (!rows.length) {
    el.innerHTML = `<div class="schedule-empty">${houseRows().length ? 'Keine passenden Hausanmeldungen gefunden.' : 'Noch keine Hausanmeldungen vorhanden.'}</div>`;
    return;
  }
  el.innerHTML = `<table class="group-table"><thead><tr><th>Adresse</th><th>Name</th><th>Telefon</th><th>Gruppe</th></tr></thead><tbody>${rows.map((h) => `<tr><td><strong>${escapeHtml(h.strasse)}</strong><br><small>${escapeHtml(h.plz)} ${escapeHtml(h.stadt)}</small></td><td>${escapeHtml(h.vorname)} ${escapeHtml(h.nachname)}</td><td>${escapeHtml(h.telefon || '-')}</td><td><select onchange="assignHouseToGroup('${h.id}', this.value)">${houseGroupOptions(h.groupId || '')}</select></td></tr>`).join('')}</tbody></table>`;
}

function renderPrintCenter() {
  const missingCount = document.getElementById('missingConsentPrintCount');
  if (missingCount) {
    const count = people.filter((p) => hasRole(p, 'sternsinger') && !p.einverstaendnis).length;
    missingCount.textContent =
      count === 0
        ? 'Derzeit keine fehlenden Erklärungen.'
        : `${count} fehlende ${count === 1 ? 'Erklärung' : 'Erklärungen'} · Aktion ${appSettings.action?.year || getNextSternsingerYear()}`;
  }
  updateHouseFeatureVisibility();
  renderHousePrintAssignments();
  const helperSelect = document.getElementById('helperPrintPersonSelect');
  if (helperSelect) {
    const previous = helperSelect.value;
    const helpers = people
      .filter((p) => hasRole(p, 'helfer'))
      .sort((a, b) =>
        `${a.vorname} ${a.nachname}`.localeCompare(`${b.vorname} ${b.nachname}`, 'de', {
          sensitivity: 'base',
        }),
      );
    helperSelect.innerHTML = helpers.length
      ? helpers
          .map((h) => `<option value="${h.id}">${escapeHtml(h.vorname)} ${escapeHtml(h.nachname)}</option>`)
          .join('')
      : '<option value="">Keine Helfer vorhanden</option>';
    if (helpers.some((h) => h.id === previous)) helperSelect.value = previous;
  }
}

async function downloadFullBackup() {
  await serverSaveChain;
  if (document.getElementById('serverSaveStatus')?.classList.contains('error')) {
    showToast(
      'Die letzte Änderung konnte nicht gespeichert werden. Bitte prüfe die Serververbindung.',
      '#e74c3c',
    );
    return;
  }
  window.location.assign(FULL_BACKUP_URL);
}

async function downloadPrintExport(url, fallbackName, button = null) {
  if (CURRENT_ROLE === 'spenden') return;
  if (button) button.disabled = true;
  try {
    await serverSaveChain;
    if (document.getElementById('serverSaveStatus')?.classList.contains('error'))
      throw new Error(
        'Die letzte Änderung konnte nicht gespeichert werden. Bitte vor dem Export die Serververbindung prüfen.',
      );
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) {
      const detail = await response.json().catch(() => ({}));
      throw new Error(detail.error || 'Export fehlgeschlagen.');
    }
    const blob = await response.blob();
    const disposition = response.headers.get('Content-Disposition') || '';
    const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] || fallbackName;
    const href = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = href;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(href), 60000);
    showToast('Datei zum Download bereit.');
  } catch (error) {
    showToast(error.message || 'Export fehlgeschlagen.', '#e74c3c');
  } finally {
    if (button) button.disabled = false;
  }
}
function exportMissingConsent() {
  return downloadPrintExport(
    '/api/export/fehlende-einverstaendniserklaerungen.docx',
    'Einverstaendniserklaerungen.docx',
    document.getElementById('missingConsentExportButton'),
  );
}
function exportMailMergeExcel() {
  return downloadPrintExport('/api/export/serienbrief.xlsx', 'sternsinger_serienbrief.xlsx');
}

function housesForGroup(groupId) {
  return houseRows()
    .filter((h) => h.groupId === groupId)
    .sort(
      (a, b) =>
        (a.strasse || '').localeCompare(b.strasse || '', 'de', { numeric: true }) ||
        (a.nachname || '').localeCompare(b.nachname || '', 'de'),
    );
}

function housePrintPageHtml(group) {
  if (appSettings.houseEnabled === false) return '';
  const rows = housesForGroup(group.id);
  if (!rows.length) return '';
  return `<div class="page house-page"><div class="header"><div class="header-title">🏠 Hausanmeldungen</div><div class="header-subtitle">${escapeHtml(group.name)}</div></div><table><thead><tr><th>Adresse</th><th>Name</th><th>Telefon</th><th>Hinweise</th></tr></thead><tbody>${rows.map((h) => `<tr><td><strong>${escapeHtml(h.strasse)}</strong><br><small>${escapeHtml(h.plz)} ${escapeHtml(h.stadt)}</small></td><td>${escapeHtml(h.vorname)} ${escapeHtml(h.nachname)}</td><td>${escapeHtml(h.telefon || '-')}</td><td>${escapeHtml(h.infos || '-')}</td></tr>`).join('')}</tbody></table><div class="footer">${rows.length} Hausanmeldung${rows.length === 1 ? '' : 'en'} · ${escapeHtml(group.name)}</div></div>`;
}

function printHouseRegistrationsByGroup() {
  ensureAppSettings();
  if (appSettings.houseEnabled === false) {
    showToast('Hausanmeldungen sind in den Einstellungen deaktiviert.', '#e67e22');
    return;
  }
  const assigned = houseRows().filter((h) => h.groupId && groups.some((g) => g.id === h.groupId));
  if (!assigned.length) {
    showToast('Noch keine Hausanmeldungen einer Gruppe zugewiesen.', '#e74c3c');
    return;
  }
  const w = window.open();
  w.document.write(
    `<html><head><title>Hausanmeldungen nach Gruppen</title><style>*{box-sizing:border-box}body{font-family:Segoe UI,Arial,sans-serif;color:#333;margin:0}@page{size:A4 portrait;margin:12mm}.page+.page{break-before:page;page-break-before:always}tr{break-inside:avoid}.header{text-align:center;border-bottom:2px solid #2d5f7a;padding-bottom:10px;margin-bottom:18px}.header-title{font-size:17px;color:#2d5f7a;font-weight:700}.header-subtitle{font-size:24px;font-weight:700;margin-top:5px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #bbb;padding:8px;text-align:left}th{background:#2d5f7a;color:#fff}.footer{margin-top:14px;color:#777;font-size:11px}</style></head><body>`,
  );
  [...groups]
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'de', { numeric: true }))
    .forEach((g) => {
      const page = housePrintPageHtml(g);
      if (page) w.document.write(page);
    });
  w.document.write('</body></html>');
  w.document.close();
  w.print();
}

// Datumsformatierer für Druck (TT.MM.JJJJ). [web:114][web:119]
function formatDateDE(isoDateString) {
  if (!isoDateString) return '';
  const [year, month, day] = isoDateString.split('-');
  if (!year || !month || !day) return isoDateString;
  return `${day}.${month}.${year}`;
}

window.addEventListener('load', async function () {
  initDesktopNav();
  await loadFromStorage();
  updateDataList();
  const categoryBtns = document.querySelectorAll('#newPersonCategories .category-btn');
  categoryBtns.forEach((btn) => {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      const role = this.dataset.category;
      if (selectedRoles.has(role)) {
        if (selectedRoles.size === 1) {
          showToast('Mindestens eine Rolle muss ausgewählt bleiben.', '#e67e22');
          return;
        }
        selectedRoles.delete(role);
      } else {
        selectedRoles.add(role);
      }
      const ordered = selectedRoleList();
      selectedCategory = ordered[0] || 'sternsinger';
      syncNewPersonCategoryUi();
    });
  });
  selectedCategory = 'sternsinger';
  selectedRoles = new Set(['sternsinger']);
  syncNewPersonCategoryUi();
  const searchGroups = document.getElementById('searchGroups');
  if (searchGroups) searchGroups.addEventListener('input', filterGroups);
  const searchDataList = document.getElementById('searchDataList');
  if (searchDataList) searchDataList.addEventListener('input', updateDataList);
  renderAllPersonTabs();
  updateAllDataTable();
  renderArchive();
  resetHouseForm();
  applyRoleUi();
  activateTab(CURRENT_ROLE === 'spenden' ? 'donations-tab' : 'overview-tab');
});

function syncNewPersonCategoryUi() {
  document
    .querySelectorAll('#newPersonCategories .category-btn')
    .forEach((btn) => btn.classList.toggle('active', selectedRoles.has(btn.dataset.category)));
  const diet = document.getElementById('newDietFields');
  if (diet) diet.hidden = !selectedRoles.has('sternsinger');
  updateNewConsentUi();
}

function updateNewConsentUi() {
  const consent = document.getElementById('inputEinverstaendnis');
  const photo = document.getElementById('inputFotoEinverstaendnis');
  const nextActionInfo = document.getElementById('inputInfoNaechsteAktion');
  const consentState = document.getElementById('newConsentState');
  const photoState = document.getElementById('newPhotoConsentState');
  const nextActionInfoState = document.getElementById('newNextActionInfoState');
  if (consentState) consentState.textContent = consent?.checked ? 'Ja' : 'Nein';
  if (photoState) photoState.textContent = photo?.checked ? 'Ja' : 'Nein';
  if (nextActionInfoState) nextActionInfoState.textContent = nextActionInfo?.checked ? 'Ja' : 'Nein';
  consent?.closest('.consent-choice-card')?.classList.toggle('is-active', !!consent.checked);
  photo?.closest('.consent-choice-card')?.classList.toggle('is-active', !!photo.checked);
  nextActionInfo?.closest('.consent-choice-card')?.classList.toggle('is-active', !!nextActionInfo.checked);
}

function syncEditDietUi() {
  const hasSternsinger = !!document.querySelector(
    '#editModal .category-btn[data-category="sternsinger"].active',
  );
  const diet = document.getElementById('editDietFields');
  if (diet) diet.hidden = !hasSternsinger;
}

function addPerson() {
  const vorname = document.getElementById('inputVorname').value.trim();
  const nachname = document.getElementById('inputNachname').value.trim();
  const adresse = document.getElementById('inputAdresse').value.trim();
  const tel = document.getElementById('inputTel').value.trim();
  const info = document.getElementById('inputInfo').value.trim();
  if (!vorname || !nachname) {
    showToast('Bitte Vorname und Nachname eingeben!', '#e74c3c');
    return;
  }
  const roles = selectedRoleList();
  if (!roles.length) {
    showToast('Bitte mindestens eine Rolle auswählen!', '#e74c3c');
    return;
  }
  const isSternsinger = roles.includes('sternsinger');
  const isHelper = roles.includes('helfer');
  const consentGiven = isSternsinger && !!document.getElementById('inputEinverstaendnis')?.checked;
  const photoConsentGiven = isSternsinger && !!document.getElementById('inputFotoEinverstaendnis')?.checked;
  const nextActionInfoGiven = isSternsinger && !!document.getElementById('inputInfoNaechsteAktion')?.checked;
  const consentTimestamp = new Date().toISOString();
  people.push({
    id: makeId('person'),
    vorname,
    nachname,
    adresse,
    tel,
    info,
    category: roles[0],
    roles,
    createdDate: new Date().toLocaleDateString('de-DE'),
    groupId: null,
    taetigkeiten: isHelper ? [] : undefined,
    einverstaendnis: isSternsinger ? consentGiven : null,
    einverstaendnisAt: isSternsinger && consentGiven ? consentTimestamp : null,
    fotoEinverstaendnis: isSternsinger ? photoConsentGiven : null,
    fotoEinverstaendnisAt: isSternsinger && photoConsentGiven ? consentTimestamp : null,
    infoNaechsteAktion: isSternsinger ? nextActionInfoGiven : null,
    infoNaechsteAktionAt: isSternsinger && nextActionInfoGiven ? consentTimestamp : null,
    einverstaendnisDatei: isSternsinger ? null : undefined,
    ernaehrung: isSternsinger ? document.getElementById('inputErnaehrung')?.value || 'normal' : undefined,
    unvertraeglichkeiten: isSternsinger
      ? document.getElementById('inputUnvertraeglichkeiten')?.value.trim() || ''
      : undefined,
    sternsingerNotiz: isSternsinger
      ? document.getElementById('inputSternsingerNotiz')?.value.trim() || ''
      : undefined,
  });
  saveToStorage();
  updateDataList();
  updateAllDataTable();
  renderAllPersonTabs();
  clearForm(true);
  showToast(`${vorname} ${nachname} hinzugefügt!`);
}

function clearForm(preserveCategory = false) {
  [
    'inputVorname',
    'inputNachname',
    'inputAdresse',
    'inputTel',
    'inputInfo',
    'inputUnvertraeglichkeiten',
    'inputSternsingerNotiz',
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const nutrition = document.getElementById('inputErnaehrung');
  if (nutrition) nutrition.value = 'normal';
  const consent = document.getElementById('inputEinverstaendnis');
  const photoConsent = document.getElementById('inputFotoEinverstaendnis');
  const nextActionInfo = document.getElementById('inputInfoNaechsteAktion');
  if (consent) consent.checked = false;
  if (photoConsent) photoConsent.checked = false;
  if (nextActionInfo) nextActionInfo.checked = false;
  if (!preserveCategory) {
    selectedCategory = 'sternsinger';
    selectedRoles = new Set(['sternsinger']);
  }
  syncNewPersonCategoryUi();
  updateNewConsentUi();
  document.getElementById('inputVorname')?.focus();
}

let sortOrder = { dataList: 'vorname', allDataTable: 'vorname' };
let sortDirection = { dataList: 'asc', allDataTable: 'asc' };

function getSortedPeople(sourceList = people) {
  let sorted = [...sourceList];
  const key = sortOrder.dataList;
  sorted.sort((a, b) => {
    let aVal = a[key] || '';
    let bVal = b[key] || '';
    if (key === 'category') {
      aVal = getPersonRoleLabel(a).toLowerCase();
      bVal = getPersonRoleLabel(b).toLowerCase();
    }
    if (key === 'groupId') {
      aVal = a.groupId ? groups.find((g) => g.id === a.groupId)?.name || '' : 'Nicht zugewiesen';
      bVal = b.groupId ? groups.find((g) => g.id === b.groupId)?.name || '' : 'Nicht zugewiesen';
    }
    const cmp = aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
    return sortDirection.dataList === 'asc' ? cmp : -cmp;
  });
  return sorted;
}

function updateDataList() {
  const dataList = document.getElementById('dataList');

  if (people.length === 0) {
    dataList.innerHTML = '<p>Noch keine Personen hinzugefügt</p>';
    return;
  }

  const searchTerm = (document.getElementById('searchDataList')?.value || '').toLowerCase();

  let sortedPeople = getSortedPeople();
  if (searchTerm) {
    sortedPeople = sortedPeople.filter(
      (p) =>
        (p.vorname + ' ' + p.nachname).toLowerCase().includes(searchTerm) ||
        (p.adresse || '').toLowerCase().includes(searchTerm) ||
        (p.tel || '').toLowerCase().includes(searchTerm) ||
        getPersonRoleLabel(p).toLowerCase().includes(searchTerm),
    );
  }

  const sortSelect = document.getElementById('dataListSort');
  if (sortSelect) sortSelect.value = sortOrder.dataList;

  if (sortedPeople.length === 0) {
    dataList.innerHTML = '<p>Keine Personen mit diesem Filter</p>';
    return;
  }

  dataList.innerHTML = sortedPeople
    .map(
      (person) => `
                <div class="data-item" draggable="${hasAnyGroupRole(person) ? 'true' : 'false'}" data-id="${person.id}">
                    <div class="data-item-info">
                        <div class="data-item-name">${escapeHtml(person.vorname)} ${escapeHtml(person.nachname)}</div>
                        <div class="data-item-category">${getPersonRoleLabel(person)}</div>
                    </div>
                    <div class="data-item-status ${person.groupId || (hasRole(person, 'helfer') && person.taetigkeiten?.length) ? 'assigned' : ''}">
${person.groupId ? 'Gruppe' : hasRole(person, 'helfer') && person.taetigkeiten?.length ? 'Helfereinsatz' : hasAnyGroupRole(person) ? 'Nicht zugewiesen' : 'Noch kein Einsatz'}
</div>
                    <div class="data-item-actions">
                        <button type="button" class="btn-icon btn-edit" onclick="editPerson('${person.id}')">${svg('pencil')}</button>
                        <button type="button" class="btn-icon btn-delete" onclick="deletePerson('${person.id}')">${svg('trash-2')}</button>
                    </div>
                </div>
            `,
    )
    .join('');

  document.querySelectorAll('.data-item').forEach((item) => {
    item.addEventListener('dragstart', (e) => {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', item.dataset.id);
    });
  });
}

function editPerson(personId) {
  const person = people.find((p) => p.id === personId);
  if (!person) return;
  editingPersonId = personId;
  document.getElementById('editVorname').value = person.vorname || '';
  document.getElementById('editNachname').value = person.nachname || '';
  document.getElementById('editAdresse').value = person.adresse || '';
  document.getElementById('editTel').value = person.tel || '';
  document.getElementById('editInfo').value = person.info || '';
  document.getElementById('editErnaehrung').value = person.ernaehrung || 'normal';
  document.getElementById('editUnvertraeglichkeiten').value = person.unvertraeglichkeiten || '';
  document.getElementById('editSternsingerNotiz').value = person.sternsingerNotiz || '';
  const roles = getPersonRoles(person);
  document
    .querySelectorAll('#editModal .category-btn')
    .forEach((btn) => btn.classList.toggle('active', roles.includes(btn.dataset.category)));
  syncEditDietUi();
  document.getElementById('editModal').classList.add('active');
}

function selectEditCategory(category) {
  const btn = document.querySelector(`#editModal .category-btn[data-category="${category}"]`);
  if (!btn) return;
  const active = document.querySelectorAll('#editModal .category-btn.active');
  if (btn.classList.contains('active') && active.length === 1) {
    showToast('Mindestens eine Rolle muss ausgewählt bleiben.', '#e67e22');
    return;
  }
  btn.classList.toggle('active');
  syncEditDietUi();
}

function savePerson() {
  const person = people.find((p) => p.id === editingPersonId);
  if (!person) return;
  person.vorname = document.getElementById('editVorname').value.trim();
  person.nachname = document.getElementById('editNachname').value.trim();
  person.adresse = document.getElementById('editAdresse').value.trim();
  person.tel = document.getElementById('editTel').value.trim();
  person.info = document.getElementById('editInfo').value.trim();
  const oldRoles = getPersonRoles(person);
  const newRoles = PERSON_ROLE_ORDER.filter((role) =>
    document.querySelector(`#editModal .category-btn[data-category="${role}"]`)?.classList.contains('active'),
  );
  if (!newRoles.length) {
    showToast('Bitte mindestens eine Rolle auswählen!', '#e74c3c');
    return;
  }
  person.roles = newRoles;
  person.category = newRoles.includes(person.category) ? person.category : newRoles[0];
  if (newRoles.includes('helfer') && !Array.isArray(person.taetigkeiten)) person.taetigkeiten = [];
  if (newRoles.includes('sternsinger')) {
    if (person.einverstaendnis == null) person.einverstaendnis = false;
    if (person.fotoEinverstaendnis == null) person.fotoEinverstaendnis = false;
    if (person.infoNaechsteAktion == null) person.infoNaechsteAktion = false;
    person.ernaehrung = document.getElementById('editErnaehrung')?.value || 'normal';
    person.unvertraeglichkeiten = document.getElementById('editUnvertraeglichkeiten')?.value.trim() || '';
    person.sternsingerNotiz = document.getElementById('editSternsingerNotiz')?.value.trim() || '';
  }
  oldRoles
    .filter((role) => !newRoles.includes(role) && ['sternsinger', 'begleiter', 'mittagessen'].includes(role))
    .forEach((role) => removePersonRoleSlots(person.id, role));
  refreshPersonGroupId(person.id);
  if (!person.vorname || !person.nachname) {
    showToast('Bitte Vorname und Nachname eingeben!', '#e74c3c');
    return;
  }
  saveToStorage();
  updateDataList();
  updateAllDataTable();
  renderGroups();
  renderAllPersonTabs();
  closeEditModal();
  showToast('Person aktualisiert!');
}

function closeEditModal() {
  document.getElementById('editModal').classList.remove('active');
  editingPersonId = null;
}

async function deletePerson(personId) {
  const doomed = people.find((p) => p.id === personId);
  if (!doomed) return;
  const ok = await askConfirm(
    'Person löschen?',
    `${doomed.vorname} ${doomed.nachname} wirklich dauerhaft löschen? Diese Aktion kann nicht rückgängig gemacht werden.`,
    'Löschen',
  );
  if (!ok) return;
  groups.forEach((g) => {
    ensureGroupCellsStructure(g);
    ROWS.forEach((row) => (g.cells[row] = (g.cells[row] || []).filter((id) => id !== personId)));
  });
  people = people.filter((p) => p.id !== personId);
  saveToStorage().then(() => deleteUnusedConsentUpload(doomed.einverstaendnisDatei?.id));
  updateDataList();
  updateAllDataTable();
  renderGroups();
  renderAllPersonTabs();
  showToast('Person gelöscht!');
}

function addGroup() {
  const g = {
    id: 'group_' + Date.now(),
    name: `Gruppe ${groups.length + 1}`,
    cells: Object.fromEntries(ROWS.map((row) => [row, []])),
    extra: null,
  };
  ensureGroupCellsStructure(g);
  ensureGroupExtraFields(g);
  groups.push(g);
  byId('searchGroups').value = byId('filterGroups').value = '';
  saveToStorage();
  renderGroups();
  renderStreetAssignments();
  showToast('Gruppe angelegt.');
  document.querySelector('[data-collapse-button="' + g.id + '"]')?.scrollIntoView({ block: 'nearest' });
}

function renderGroups() {
  updateNavCounts();
  const container = document.getElementById('groupsContainer');
  if (groups.length === 0) {
    if (byId('personSidebar').parentElement.classList.contains('with-people')) togglePeoplePanel();
    container.innerHTML = `<div class="empty-state"><h3>Noch keine Gruppen</h3><p>Lege deine erste Gruppe an und besetze anschließend die Rollen.</p></div>`;
    updateStats();
    return;
  }
  updateStats();
  const sortedGroups = groupsInDisplayOrder();
  container.innerHTML = sortedGroups
    .map((group) => {
      ensureGroupCellsStructure(group);
      ensureGroupExtraFields(group);
      const complete = isGroupComplete(group);
      const count = countGroupPersons(group);
      const openCount = missingRoles(group).length;
      const occupancy = complete
        ? 'Vollständig'
        : openCount === 1
          ? '1 Pflichtrolle offen'
          : openCount + ' Pflichtrollen offen';
      const slots = ROWS.map((row) => {
        const p = validGroupSlotPerson(group, row);
        const optional = row === 'Sternhüter';
        const label = escapeHtml(row);
        return `<article class="roster-slot ${p ? 'filled' : 'empty'}" data-group-id="${group.id}" data-row="${label}" data-person-id="${p?.id || ''}" ondragover="allowDrop(event)" ondragleave="dragLeave(event)" ondrop="drop(event)">
                        <div class="slot-role">${label}${optional ? '<small>Optional</small>' : ''}</div>
                        ${
                          p
                            ? `<div class="slot-body">
                            <button class="person-name" onclick="editPerson('${p.id}')" title="Person bearbeiten">${fullName(p)}</button>${warnings(p)}
                            <div class="slot-meta">${[p.tel, p.adresse].filter(Boolean).map(escapeHtml).join(' · ')}</div>
                            ${personNotes(p)}
                        </div>
                        <div class="row-actions">
                        ${tool('refresh-cw', 'Person wechseln', `openPersonAssignment('${group.id}','${row}')`)}
                        ${tool('x', 'Aus Gruppe entfernen', `removeFromGroup('${group.id}','${row}','${p.id}')`, 'danger')}
                        </div>`
                            : `<button type="button" class="slot-primary-action" onclick="openPersonAssignment('${group.id}','${row}')" aria-label="${label} auswählen">${svg('plus')}Auswählen</button>`
                        }
                    </article>`;
      }).join('');
      return `<section class="group-card" data-group-id="${group.id}">
                    <div class="group-header">
                        <button class="group-identity" aria-expanded="${!collapsedGroups[group.id]}" data-collapse-button="${group.id}" onclick="toggleGroupCollapse('${group.id}')">
                            ${svg('chevron-right')}<span><strong>${escapeHtml(group.name)}</strong>
                            <span class="group-subtitle ${complete ? 'success' : 'pending'}">${occupancy} · ${count} ${count === 1 ? 'Person' : 'Personen'}</span></span>
                        </button>
                        <div class="row-actions">
                          ${tool('pencil', 'Gruppe umbenennen', `renameGroup('${group.id}')`)}
                          ${tool('printer', 'Gruppe drucken', `printSingleGroup('${group.id}')`)}
                          ${tool('trash-2', 'Gruppe löschen', `deleteGroup('${group.id}')`, 'danger')}
                        </div>
                    </div>
                    <div class="group-content ${collapsedGroups[group.id] ? 'collapsed' : ''}" data-group-content="${group.id}">
                        <div class="roster-grid">${slots}</div>
                        <div class="group-streets">
                          <div class="group-streets-head"><h4>${svg('route')} Straßen & Teilstücke</h4>
                          <div class="inline-actions"><button class="btn btn-small" onclick="openGroupStreetEditor('${group.id}')">Bearbeiten</button>
                          <button class="btn btn-small" onclick="openGroupRouteMap('${group.id}')">${svg('map')}Karte</button></div></div>
                          ${groupStreetSummaryHtml(group)}
                          ${groupMeetingEditorHtml(group)}
                        </div>
                        <details class="group-details">
                            <summary>Termine & Rückgabe</summary>
                            
<div class="group-extra modern-group-extra">
                                <div class="form-group"><label>Kleiderausgabe – Datum</label><input type="date" value="${group.extra.kleiderDatum}" onchange="updateGroupExtra('${group.id}','kleiderDatum',this.value)"></div>
                                <div class="form-group"><label>Kleiderausgabe – Uhrzeit</label><input type="time" value="${group.extra.kleiderZeit}" onchange="updateGroupExtra('${group.id}','kleiderZeit',this.value)"></div>
                                <div class="form-group"><label>Gottesdienst – Datum</label><input type="date" value="${group.extra.gdDatum}" onchange="updateGroupExtra('${group.id}','gdDatum',this.value)"></div>
                                <div class="form-group"><label>Gottesdienst – Uhrzeit</label><input type="time" value="${group.extra.gdZeit}" onchange="updateGroupExtra('${group.id}','gdZeit',this.value)"></div>
                                <div class="form-group"><label>Gestartet um</label><input type="text" value="${escapeHtml(group.extra.gestartetUm)}" onchange="updateGroupExtra('${group.id}','gestartetUm',this.value)" placeholder="handschriftlich / optional"></div>
                                <div class="form-group"><label>Zurückgekommen um</label><input type="text" value="${escapeHtml(group.extra.zurueckUm)}" onchange="updateGroupExtra('${group.id}','zurueckUm',this.value)" placeholder="handschriftlich / optional"></div>
                                <div class="form-group"><label>Spendenergebnis</label><input type="text" value="${escapeHtml(group.extra.spendenErgebnis)}" onchange="updateGroupExtra('${group.id}','spendenErgebnis',this.value)" placeholder="optional"></div>
                                <div class="form-group"><label>Geprüft von</label><input type="text" value="${escapeHtml(group.extra.geprueftVon)}" onchange="updateGroupExtra('${group.id}','geprueftVon',this.value)" placeholder="Unterschrift / optional"></div>
                            </div>
                        </details>
                    </div>
                </section>`;
    })
    .join('');
  filterGroups();
}

function updateGroupExtra(groupId, field, value) {
  const g = groups.find((x) => x.id === groupId);
  if (!g) return;
  ensureGroupCellsStructure(g);
  ensureGroupExtraFields(g);
  g.extra[field] = value;
  if (field === 'kleiderDatum' || field === 'kleiderZeit') {
    g.extra.kleiderTerminManuell = true;
  }
  saveToStorage();
}

function allowDrop(e) {
  e.preventDefault();
  e.currentTarget.classList.add('drag-over');
}

function dragLeave(e) {
  e.currentTarget.classList.remove('drag-over');
}

function drop(e) {
  e.preventDefault();
  e.currentTarget.classList.remove('drag-over');

  const groupId = e.currentTarget.dataset.groupId;
  const row = e.currentTarget.dataset.row;
  const group = groups.find((g) => g.id === groupId);
  if (!group) return;
  ensureGroupCellsStructure(group);

  const personId = e.dataTransfer.getData('text/plain');
  if (!personId) return;
  const person = people.find((p) => p.id === personId);
  if (!person) return;

  if (group.cells[row].includes(personId)) {
    showToast('Person ist bereits in dieser Zeile!', '#e74c3c');
    return;
  }
  const requiredRole = assignmentCategoryForRow(row);
  if (!hasRole(person, requiredRole)) {
    showToast(
      `Für diesen Platz braucht die Person die Rolle „${PERSON_ROLE_LABELS[requiredRole]}“.`,
      '#e74c3c',
    );
    return;
  }
  if (group.cells[row].length >= MAX_PER_CELL) {
    showToast('Dieser Gruppenplatz ist bereits belegt!', '#e74c3c');
    return;
  }

  if (person.groupId && person.groupId !== groupId) {
    groups.forEach((g) => {
      ensureGroupCellsStructure(g);
      ROWS.forEach((r) => {
        g.cells[r] = (g.cells[r] || []).filter((id) => id !== personId);
      });
    });
  } else {
    groups.forEach((g) => {
      ensureGroupCellsStructure(g);
      ROWS.forEach((r) => {
        if (assignmentCategoryForRow(r) === requiredRole)
          g.cells[r] = (g.cells[r] || []).filter((id) => id !== personId);
      });
    });
  }

  group.cells[row].push(personId);
  refreshPersonGroupId(personId);
  saveToStorage();
  updateDataList();
  renderGroups();
  renderAllPersonTabs();
  showToast('Person zugeordnet!');
}

function removeFromGroup(groupId, row, personId) {
  const group = groups.find((g) => g.id === groupId);
  if (group) {
    ensureGroupCellsStructure(group);
    group.cells[row] = (group.cells[row] || []).filter((id) => id !== personId);
    refreshPersonGroupId(personId);
  }
  saveToStorage();
  updateDataList();
  renderGroups();
  renderAllPersonTabs();
  showToast('Person aus diesem Gruppenplatz entfernt!');
}

async function deleteGroup(groupId) {
  const group = groups.find((g) => g.id === groupId);
  if (!group) return;
  const ok = await askConfirm(
    'Gruppe löschen?',
    `${group.name} wirklich dauerhaft löschen? Zugeordnete Personen werden wieder freigegeben.`,
    'Löschen',
  );
  if (!ok) return;
  groups = groups.filter((g) => g.id !== groupId);
  people.forEach((p) => {
    if (p.groupId === groupId) p.groupId = null;
  });
  ensureAppSettings();
  appSettings.houseRegistrations.forEach((h) => {
    if (h.groupId === groupId) h.groupId = null;
  });
  delete collapsedGroups[groupId];
  saveToStorage();
  updateDataList();
  updateAllDataTable();
  renderGroups();
  renderAllPersonTabs();
  renderStreetAssignments();
  renderPrintCenter();
  showToast('Gruppe gelöscht!');
}

function getSortedTableData(sourceList = people) {
  let sorted = [...sourceList];
  const key = sortOrder.allDataTable;
  sorted.sort((a, b) => {
    let aVal = a[key] || '';
    let bVal = b[key] || '';
    if (key === 'category') {
      aVal = getPersonRoleLabel(a).toLowerCase();
      bVal = getPersonRoleLabel(b).toLowerCase();
    }
    if (key === 'groupId') {
      aVal = a.groupId ? groups.find((g) => g.id === a.groupId)?.name || '' : 'Nicht zugewiesen';
      bVal = b.groupId ? groups.find((g) => g.id === b.groupId)?.name || '' : 'Nicht zugewiesen';
    }
    const cmp = aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
    return sortDirection.allDataTable === 'asc' ? cmp : -cmp;
  });
  return sorted;
}

function updateAllDataTable() {
  const table = document.getElementById('allDataTable');
  if (!table) return;
  if (people.length === 0) {
    document.getElementById('personResult').textContent = '0 Personen';
    table.innerHTML = '<div class="schedule-empty">Noch keine Personen hinzugefügt.</div>';
    return;
  }
  const searchTerm = (document.getElementById('searchPersons')?.value || '').toLowerCase();
  const category = document.getElementById('filterCategory')?.value || '';
  const status = document.getElementById('filterStatus')?.value || '';
  let filtered = people.filter((p) => {
    const matchSearch =
      !searchTerm ||
      `${p.vorname || ''} ${p.nachname || ''} ${p.tel || ''} ${p.adresse || ''} ${p.info || ''} ${p.unvertraeglichkeiten || ''} ${p.sternsingerNotiz || ''} ${getPersonRoleLabel(p)}`
        .toLowerCase()
        .includes(searchTerm);
    const matchCat = !category || hasRole(p, category);
    const matchStat =
      !status ||
      (status === 'group-ready'
        ? hasAnyGroupRole(p) && !p.groupId
        : status === 'assigned'
          ? !!p.groupId
          : !p.groupId);
    return matchSearch && matchCat && matchStat;
  });
  filtered = getSortedTableData(filtered);
  document.getElementById('personResult').textContent =
    filtered.length + ' von ' + people.length + ' Personen';
  document.getElementById('mobileSort').value = sortOrder.allDataTable;
  if (!filtered.length) {
    table.innerHTML = '<div class="schedule-empty">Keine Personen mit diesen Filtern gefunden.</div>';
    return;
  }
  table.innerHTML = peopleTable(filtered, 'all');
}

function getCategoryLabel(cat) {
  return (
    {
      sternsinger: 'Sternsinger',
      begleiter: 'Begleiter',
      mittagessen: 'Mittagessen',
      helfer: 'Helfer',
    }[cat] || cat
  );
}

function categoryUi(category) {
  return {
    sternsinger: {
      table: 'sternsingerTable',
      stats: 'sternsingerStats',
      search: 'searchSternsinger',
      status: 'statusSternsinger',
      label: 'Sternsinger',
    },
    begleiter: {
      table: 'begleiterTable',
      stats: 'begleiterStats',
      search: 'searchBegleiter',
      status: 'statusBegleiter',
      label: 'Begleiter',
    },
    mittagessen: {
      table: 'mittagessenTable',
      stats: 'mittagessenStats',
      search: 'searchMittagessen',
      status: 'statusMittagessen',
      label: 'Mittagessen',
    },
  }[category];
}

function focusNewPerson(category = 'sternsinger') {
  selectedCategory = PERSON_ROLE_ORDER.includes(category) ? category : 'sternsinger';
  selectedRoles = new Set([selectedCategory]);
  syncNewPersonCategoryUi();
  activateTab('new-person-tab');
  setTimeout(() => document.getElementById('inputVorname')?.focus(), 80);
}

function groupNameForPerson(p) {
  return p.groupId ? groups.find((g) => g.id === p.groupId)?.name || 'Zugewiesen' : '';
}

function photoWarningHtml(person) {
  if (!hasRole(person, 'sternsinger') || person.fotoEinverstaendnis) return '';
  return '<span class="photo-warning" title="Keine Fotoerlaubnis hinterlegt">Keine Fotos</span>';
}

function renderPersonCategory(category) {
  const ui = categoryUi(category);
  if (!ui) return;
  const table = document.getElementById(ui.table);
  const stats = document.getElementById(ui.stats);
  if (!table) return;
  normalizeSternsingerFields();
  const search = (document.getElementById(ui.search)?.value || '').trim().toLowerCase();
  const status = document.getElementById(ui.status)?.value || '';
  const all = people.filter((p) => hasRole(p, category));
  const photoFilter = category === 'sternsinger' ? document.getElementById('photoFilter') : null;
  if (photoFilter)
    document.getElementById('consentFilter').querySelector('[value="missing"]').textContent =
      'Erklärung fehlt (' + all.filter((p) => !p.einverstaendnis).length + ')';
  if (photoFilter) {
    const missing = all.filter((p) => !p.fotoEinverstaendnis).length;
    photoFilter.querySelector('[value="missing"]').textContent = `Ohne Fotoerlaubnis (${missing})`;
  }
  let rows = all
    .filter((p) => {
      if (category === 'sternsinger') {
        const consent = document.getElementById('consentFilter').value;
        if (consent && (consent === 'granted') !== !!p.einverstaendnis) return false;
      }
      if (photoFilter?.value === 'missing' && p.fotoEinverstaendnis) return false;
      if (photoFilter?.value === 'granted' && !p.fotoEinverstaendnis) return false;
      const haystack =
        `${p.vorname || ''} ${p.nachname || ''} ${p.adresse || ''} ${p.tel || ''} ${p.info || ''} ${p.unvertraeglichkeiten || ''} ${p.sternsingerNotiz || ''} ${foodLabel(p.ernaehrung)}`.toLowerCase();
      const roleAssigned = personHasAssignmentForRole(p.id, category);
      return (
        (!search || haystack.includes(search)) &&
        (!status || (status === 'assigned' ? roleAssigned : !roleAssigned))
      );
    })
    .sort((a, b) =>
      `${a.nachname || ''} ${a.vorname || ''}`.localeCompare(`${b.nachname || ''} ${b.vorname || ''}`, 'de'),
    );
  const assigned = all.filter((p) => personHasAssignmentForRole(p.id, category)).length;
  if (stats) {
    if (category === 'sternsinger') {
      stats.innerHTML = `<button onclick="resetChildrenFilters()"><b>${rows.length} / ${all.length}</b> angezeigt</button><div class="person-stat"><strong>${assigned}</strong><span>zugewiesen</span></div><button onclick="showChildren('consent')"><b>${all.filter((p) => !p.einverstaendnis).length}</b> ohne Erklärung</button><button onclick="showChildren('photo')"><b>${all.filter((p) => !p.fotoEinverstaendnis).length}</b> ohne Fotoerlaubnis</button>`;
    } else {
      stats.innerHTML = `<div class="person-stat"><strong>${all.length}</strong><span>${ui.label} gesamt</span></div><div class="person-stat"><strong>${assigned}</strong><span>zugewiesen</span></div><div class="person-stat"><strong>${all.length - assigned}</strong><span>noch frei</span></div>`;
    }
  }
  if (!rows.length) {
    table.innerHTML = `<div class="schedule-empty">${all.length ? 'Keine passenden Einträge gefunden.' : `Noch keine ${ui.label} angelegt.`}</div>`;
    return;
  }
  table.innerHTML = peopleTable(rows, category);
}
function updateNavCounts() {
  ensureAppSettings();
  const counts = {
    navCountGroups: groups.length,
    navCountAllPeople: people.length,
    navCountSternsinger: people.filter((p) => hasRole(p, 'sternsinger')).length,
    navCountBegleiter: people.filter((p) => hasRole(p, 'begleiter')).length,
    navCountMittagessen: people.filter((p) => hasRole(p, 'mittagessen')).length,
    navCountHelfer: people.filter((p) => hasRole(p, 'helfer')).length,
    navCountStreets: appSettings.streets.length,
    navCountHouses: appSettings.houseRegistrations.length,
  };
  Object.entries(counts).forEach(([id, value]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  });
}

const DONATION_COINS = ['0.01', '0.02', '0.05', '0.10', '0.20', '0.50', '1', '2'];
const DONATION_BILLS = ['5', '10', '20', '50', '100', '200'];
let activeDonationGroupId = null;
let donationHeaderEditMode = false;

function donationRecord(groupId) {
  ensureAppSettings();
  const d = appSettings.donations;
  if (!d.records[groupId] || typeof d.records[groupId] !== 'object')
    d.records[groupId] = { time: '', other: '', coins: {}, bills: {} };
  const r = d.records[groupId];
  if (!r.coins || typeof r.coins !== 'object') r.coins = {};
  if (!r.bills || typeof r.bills !== 'object') r.bills = {};
  DONATION_COINS.forEach((k) => {
    if (r.coins[k] === undefined) r.coins[k] = 0;
  });
  DONATION_BILLS.forEach((k) => {
    if (r.bills[k] === undefined) r.bills[k] = 0;
  });
  if (r.time === undefined) r.time = '';
  if (r.other === undefined) r.other = '';
  return r;
}

function donationRecordSum(r) {
  let sum = 0;
  DONATION_COINS.forEach((k) => (sum += (parseInt(r.coins[k]) || 0) * parseFloat(k)));
  DONATION_BILLS.forEach((k) => (sum += (parseInt(r.bills[k]) || 0) * parseFloat(k)));
  return Math.round((sum + Number.EPSILON) * 100) / 100;
}
function donationTotal() {
  return groups.reduce((sum, g) => sum + donationRecordSum(donationRecord(g.id)), 0);
}
function moneyEuro(v) {
  return Number(v || 0).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
}
function donationsAreEditable() {
  const d = appSettings.donations || {};
  return CAN_MANAGE_DONATIONS && (!d.closed || donationEditUnlocked);
}

async function startDonationSession() {
  if (!CAN_MANAGE_DONATIONS) {
    showToast('Dieser Benutzer darf keine Spenden bearbeiten.', '#e74c3c');
    return;
  }
  const date = document.getElementById('donationDate')?.value || '';
  const auditor1 = document.getElementById('donationAuditor1')?.value.trim() || '';
  const auditor2 = document.getElementById('donationAuditor2')?.value.trim() || '';
  if (!date || !auditor1 || !auditor2) {
    showToast('Bitte Datum und beide Prüfer angeben.', '#e74c3c');
    return;
  }
  ensureAppSettings();
  const d = appSettings.donations;
  if (d.closed && !donationEditUnlocked) {
    showToast('Die Spendenerfassung ist abgeschlossen. Erst entsperren.', '#e67e22');
    return;
  }
  d.date = date;
  d.auditor1 = auditor1;
  d.auditor2 = auditor2;
  d.started = true;
  donationHeaderEditMode = false;
  await saveToStorage();
  renderDonations();
  showToast('Spendenerfassung gestartet.');
}

function editDonationHeader() {
  if (!donationsAreEditable()) {
    showToast('Spendenerfassung ist gesperrt.', '#e67e22');
    return;
  }
  donationHeaderEditMode = true;
  renderDonations();
  setTimeout(() => document.getElementById('donationDate')?.focus(), 30);
}

function renderDonations() {
  ensureAppSettings();
  const d = appSettings.donations;
  const setup = document.getElementById('donationSetupGate');
  const active = document.getElementById('donationActiveArea');
  const showSetup = !d.started || donationHeaderEditMode;
  if (setup) setup.hidden = !showSetup;
  if (active) active.hidden = showSetup;
  const date = document.getElementById('donationDate');
  if (date) date.value = d.date || '';
  const a1 = document.getElementById('donationAuditor1');
  if (a1) a1.value = d.auditor1 || '';
  const a2 = document.getElementById('donationAuditor2');
  if (a2) a2.value = d.auditor2 || '';
  [date, a1, a2].forEach((el) => {
    if (el) el.disabled = !CAN_MANAGE_DONATIONS || (d.closed && !donationEditUnlocked);
  });
  if (showSetup) return;
  const header = document.getElementById('donationHeaderSummary');
  if (header)
    header.innerHTML = `<span><strong>Datum:</strong> ${escapeHtml(formatDateDE(d.date) || '–')}</span><span><strong>Prüfer:</strong> ${escapeHtml(d.auditor1 || '–')} · ${escapeHtml(d.auditor2 || '–')}</span>`;
  const banner = document.getElementById('donationLockBanner');
  const unlockBtn = document.getElementById('donationUnlockBtn');
  const relockBtn = document.getElementById('donationRelockBtn');
  const finalBtn = document.getElementById('donationFinalizeBtn');
  if (banner) {
    banner.className = 'donation-lock-banner';
    if (d.closed) {
      banner.classList.add('active');
      if (donationEditUnlocked) {
        banner.classList.add('unlocked');
        banner.textContent = 'Abschluss vorhanden – Bearbeitung für diese Sitzung entsperrt.';
      } else
        banner.textContent = `Spendenerfassung abgeschlossen${d.closedBy ? ' durch ' + d.closedBy : ''}. Änderungen sind gesperrt.`;
    }
  }
  if (unlockBtn) unlockBtn.hidden = !(d.closed && !donationEditUnlocked && CAN_MANAGE_DONATIONS);
  if (relockBtn) relockBtn.hidden = !(d.closed && donationEditUnlocked && CAN_MANAGE_DONATIONS);
  if (finalBtn) finalBtn.hidden = !!d.closed;
  document.querySelectorAll('#donations-tab .donation-edit-control').forEach((el) => {
    el.disabled = !donationsAreEditable();
  });
  if (!groups.length) {
    document.getElementById('donationGroupTabs').innerHTML = '';
    document.getElementById('donationGroupEditor').innerHTML =
      '<div class="schedule-empty">Bitte zuerst mindestens eine Gruppe anlegen.</div>';
    renderDonationSummary();
    renderDonationChart();
    return;
  }
  if (!activeDonationGroupId || !groups.some((g) => g.id === activeDonationGroupId))
    activeDonationGroupId = groups[0].id;
  document.getElementById('donationGroupTabs').innerHTML = groups
    .map(
      (g) =>
        `<button type="button" class="${g.id === activeDonationGroupId ? 'active' : ''}" onclick="selectDonationGroup('${g.id}')">${escapeHtml(g.name)} · ${moneyEuro(donationRecordSum(donationRecord(g.id)))}</button>`,
    )
    .join('');
  renderDonationEditor();
  renderDonationSummary();
  renderDonationChart();
}

async function commitCurrentDonationEditor() {
  if (!activeDonationGroupId || !donationsAreEditable()) return false;
  const editor = document.getElementById('donationGroupEditor');
  if (!editor) return false;
  const r = donationRecord(activeDonationGroupId);
  let changed = false;
  editor.querySelectorAll('[data-donation-meta]').forEach((el) => {
    const key = el.dataset.donationMeta;
    const value = el.value || '';
    if (r[key] !== value) {
      r[key] = value;
      changed = true;
    }
  });
  editor.querySelectorAll('[data-donation-type][data-donation-key]').forEach((el) => {
    const type = el.dataset.donationType,
      key = el.dataset.donationKey,
      value = Math.max(0, parseInt(el.value) || 0);
    if ((parseInt(r[type][key]) || 0) !== value) {
      r[type][key] = value;
      changed = true;
    }
  });
  if (changed) await saveToStorage();
  return changed;
}
async function selectDonationGroup(id) {
  if (id === activeDonationGroupId) return;
  const previous = activeDonationGroupId;
  const changed = await commitCurrentDonationEditor();
  activeDonationGroupId = id;
  renderDonations();
  if (previous && changed) showToast('Spenden für die vorherige Gruppe gespeichert.');
}
function renderDonationEditor() {
  const el = document.getElementById('donationGroupEditor');
  const g = groups.find((x) => x.id === activeDonationGroupId);
  if (!el || !g) return;
  const r = donationRecord(g.id);
  const editable = donationsAreEditable();
  const disabled = editable ? '' : 'disabled';
  const mk = (type, keys) =>
    keys
      .map((k) => {
        const count = parseInt(r[type][k]) || 0;
        const denom = parseFloat(k);
        const subtotal = count * denom;
        return `<article class="denomination-card ${type === 'bills' ? 'bill-card' : 'coin-card'} ${count ? 'has-value' : ''}"><div class="denomination-top"><span class="denomination-kind">${type === 'coins' ? 'Münze' : 'Schein'}</span><strong>${moneyEuro(denom)}</strong></div><div class="denomination-stepper"><button type="button" class="step-btn minus" ${disabled} aria-label="Ein Stück weniger" onclick="adjustDonationValue('${g.id}','${type}','${k}',-1)">${svg('minus')}</button><input class="count-input" type="number" min="0" step="1" inputmode="numeric" value="${count}" data-donation-type="${type}" data-donation-key="${k}" ${disabled} aria-label="Anzahl ${moneyEuro(denom)}" onchange="updateDonationValue('${g.id}','${type}','${k}',this.value)" onfocus="this.select()"><button type="button" class="step-btn plus" ${disabled} aria-label="Ein Stück mehr" onclick="adjustDonationValue('${g.id}','${type}','${k}',1)">${svg('plus')}</button></div><div class="denomination-subtotal">${count ? moneyEuro(subtotal) : 'noch 0 Stück'}</div></article>`;
      })
      .join('');
  el.innerHTML = `${editable ? '' : '<div class="readonly-note">Nur Ansicht. Die Spendenerfassung ist abgeschlossen oder dieser Benutzer besitzt keine Bearbeitungsrechte.</div>'}<div class="donation-group-card modern-donation-card"><div class="donation-group-head"><div><h3>${escapeHtml(g.name)}</h3><div class="settings-help">Anzahl eingeben oder mit Plus und Minus ändern.</div></div><div class="donation-group-sum"><span>Gruppensumme</span>${moneyEuro(donationRecordSum(r))}</div></div><div class="donation-meta-grid"><div class="form-group"><label>Ankunftszeit</label><input type="time" data-donation-meta="time" value="${escapeHtml(r.time)}" ${disabled} onchange="updateDonationMeta('${g.id}','time',this.value)"></div><div class="form-group"><label>Notiz</label><input type="text" data-donation-meta="other" value="${escapeHtml(r.other)}" ${disabled} placeholder="optional" onchange="updateDonationMeta('${g.id}','other',this.value)"></div></div><section class="denomination-section"><div class="denomination-section-head"><h4>Münzen</h4><span>1 Cent bis 2 Euro</span></div><div class="money-grid modern-money-grid">${mk('coins', DONATION_COINS)}</div></section><section class="denomination-section"><div class="denomination-section-head"><h4>Scheine</h4><span>5 bis 200 Euro</span></div><div class="money-grid modern-money-grid">${mk('bills', DONATION_BILLS)}</div></section></div>`;
}

function updateDonationMeta(groupId, key, value) {
  if (!donationsAreEditable()) return;
  const r = donationRecord(groupId);
  r[key] = value;
  saveToStorage();
  renderDonations();
}
function updateDonationValue(groupId, type, key, value) {
  if (!donationsAreEditable()) return;
  const r = donationRecord(groupId);
  r[type][key] = Math.max(0, parseInt(value) || 0);
  saveToStorage();
  renderDonations();
}
function adjustDonationValue(groupId, type, key, delta) {
  if (!donationsAreEditable()) return;
  const r = donationRecord(groupId);
  r[type][key] = Math.max(0, (parseInt(r[type][key]) || 0) + delta);
  saveToStorage();
  renderDonations();
}
function renderDonationSummary() {
  const el = document.getElementById('donationSummary');
  if (!el) return;
  const total = donationTotal();
  const counted = groups.filter((g) => donationRecordSum(donationRecord(g.id)) > 0).length;
  el.innerHTML = `<div class="donation-summary-card">Gesamtsumme<strong>${moneyEuro(total)}</strong></div><div class="donation-summary-card">Gruppen erfasst<strong>${counted} / ${groups.length}</strong></div><div class="donation-summary-card">Status<strong>${appSettings.donations.closed ? 'abgeschlossen' : 'offen'}</strong></div>`;
}
function renderDonationChart() {
  const el = document.getElementById('donationChart');
  if (!el) return;
  const rows = groups.map((g) => ({ g, sum: donationRecordSum(donationRecord(g.id)) }));
  const max = Math.max(1, ...rows.map((x) => x.sum));
  el.innerHTML =
    rows
      .map(
        (x) =>
          `<div class="donation-chart-row"><strong>${escapeHtml(x.g.name)}</strong><div class="donation-chart-track"><div class="donation-chart-bar" style="width:${Math.max(0, (x.sum / max) * 100)}%"></div></div><span>${moneyEuro(x.sum)}</span></div>`,
      )
      .join('') || '<div class="schedule-empty">Noch keine Gruppen.</div>';
}

function openDonationLiveDisplay() {
  const w = window.open(
    '/spenden-live',
    'sternsinger_spenden_live',
    'popup=yes,width=1600,height=900,resizable=yes',
  );
  if (!w) {
    showToast('Popup wurde blockiert. Bitte Popups für diese Seite erlauben.', '#e67e22');
    return;
  }
  w.focus();
}

async function finalizeDonations() {
  if (!CAN_MANAGE_DONATIONS) return;
  const ok = await askConfirm(
    'Spendenerfassung abschließen?',
    `Der aktuelle Stand von ${moneyEuro(donationTotal())} wird abgeschlossen. Danach sind Änderungen nur nach erneuter Anmeldung mit Spenden-/Superadmin-Passwort möglich.`,
    'Jetzt abschließen',
  );
  if (!ok) return;
  await serverSaveChain.catch(() => {});
  try {
    const r = await fetch('/api/donations/finalize', { method: 'POST' });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Abschluss fehlgeschlagen.');
    donationEditUnlocked = false;
    await loadFromStorage();
    renderDonations();
    showToast('Spendenerfassung wurde abgeschlossen.');
  } catch (err) {
    showToast(err.message || 'Abschluss fehlgeschlagen.', '#e74c3c');
  }
}
function openDonationResetModal() {
  if (!CAN_MANAGE_DONATIONS) return;
  const m = document.getElementById('donationResetModal');
  const pw = document.getElementById('donationResetPassword');
  if (pw) pw.value = '';
  m?.classList.add('active');
  setTimeout(() => pw?.focus(), 30);
}
function closeDonationResetModal() {
  document.getElementById('donationResetModal')?.classList.remove('active');
}
async function submitDonationReset() {
  const password = document.getElementById('donationResetPassword')?.value || '';
  if (!password) {
    showToast('Bitte das Superadmin-Passwort eingeben.', '#e74c3c');
    return;
  }
  try {
    const r = await fetch('/api/donations/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Zurücksetzen fehlgeschlagen.');
    closeDonationResetModal();
    donationEditUnlocked = false;
    activeDonationGroupId = null;
    donationHeaderEditMode = false;
    await loadFromStorage();
    renderDonations();
    showToast('Spendendaten vollständig zurückgesetzt.');
  } catch (err) {
    showToast(err.message || 'Zurücksetzen fehlgeschlagen.', '#e74c3c');
  }
}

function openDonationUnlockModal() {
  if (!CAN_MANAGE_DONATIONS) return;
  const m = document.getElementById('donationUnlockModal');
  document.getElementById('donationUnlockUser').value = CURRENT_ROLE === 'spenden' ? CURRENT_USER : '';
  document.getElementById('donationUnlockPassword').value = '';
  m.classList.add('active');
  setTimeout(
    () =>
      document
        .getElementById(CURRENT_ROLE === 'spenden' ? 'donationUnlockPassword' : 'donationUnlockUser')
        ?.focus(),
    30,
  );
}
function closeDonationUnlockModal() {
  document.getElementById('donationUnlockModal')?.classList.remove('active');
}
async function submitDonationUnlock() {
  const username = document.getElementById('donationUnlockUser')?.value.trim() || '';
  const password = document.getElementById('donationUnlockPassword')?.value || '';
  if (!username || !password) {
    showToast('Bitte Benutzername und Passwort eingeben.', '#e74c3c');
    return;
  }
  try {
    const r = await fetch('/api/donations/unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Entsperren fehlgeschlagen.');
    donationEditUnlocked = true;
    closeDonationUnlockModal();
    renderDonations();
    showToast('Bearbeitung für 30 Minuten entsperrt.');
  } catch (err) {
    showToast(err.message || 'Entsperren fehlgeschlagen.', '#e74c3c');
  }
}
async function relockDonations() {
  await fetch('/api/donations/relock', { method: 'POST' }).catch(() => {});
  donationEditUnlocked = false;
  renderDonations();
  showToast('Spendenerfassung wieder gesperrt.');
}

function donationRowsForPrint(r) {
  return [
    ...DONATION_COINS.map((k) => [
      moneyEuro(parseFloat(k)),
      parseInt(r.coins[k]) || 0,
      (parseInt(r.coins[k]) || 0) * parseFloat(k),
    ]),
    ...DONATION_BILLS.map((k) => [
      moneyEuro(parseFloat(k)),
      parseInt(r.bills[k]) || 0,
      (parseInt(r.bills[k]) || 0) * parseFloat(k),
    ]),
  ];
}
function printAllDonations() {
  if (!groups.length) {
    showToast('Keine Gruppen vorhanden.', '#e74c3c');
    return;
  }
  const d = appSettings.donations;
  const w = window.open();
  w.document.write(
    `<html><head><title>Spendenerfassung</title><style>body{font-family:Arial;color:#333;margin:0}.page{page-break-after:always;padding:22px}.head{text-align:center;border-bottom:2px solid #f39c12;margin-bottom:14px;padding-bottom:8px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #aaa;padding:7px;text-align:right}th:first-child,td:first-child{text-align:left}th{background:#f39c12;color:#fff}.sum{font-size:20px;font-weight:bold;text-align:right;margin-top:12px}.sign{display:flex;justify-content:space-between;margin-top:45px}.line{width:42%;border-top:1px solid #333;padding-top:5px}</style></head><body>`,
  );
  groups.forEach((g) => {
    const r = donationRecord(g.id);
    const rows = donationRowsForPrint(r);
    w.document.write(
      `<div class="page"><div class="head"><h1>Spendenerfassung</h1><h2>${escapeHtml(g.name)}</h2><div>${escapeHtml(formatDateDE(d.date) || '')} ${r.time ? `· Ankunft ${escapeHtml(r.time)} Uhr` : ''}</div></div><table><thead><tr><th>Nennwert</th><th>Anzahl</th><th>Betrag</th></tr></thead><tbody>${rows.map((x) => `<tr><td>${x[0]}</td><td>${x[1]}</td><td>${moneyEuro(x[2])}</td></tr>`).join('')}</tbody></table>${r.other ? `<p><strong>Sonstiges:</strong> ${escapeHtml(r.other)}</p>` : ''}<div class="sum">Summe: ${moneyEuro(donationRecordSum(r))}</div><div class="sign"><div class="line">${escapeHtml(d.auditor1 || 'Prüfer 1')}</div><div class="line">${escapeHtml(d.auditor2 || 'Prüfer 2')}</div></div></div>`,
    );
  });
  w.document.write('</body></html>');
  w.document.close();
  w.print();
}
function exportDonationsCsv() {
  const d = appSettings.donations;
  const head = [
    'Gruppe',
    'Datum',
    'Ankunft',
    'Summe',
    'Sonstiges',
    ...DONATION_COINS.map((k) => 'Münze ' + k),
    ...DONATION_BILLS.map((k) => 'Schein ' + k),
  ];
  const rows = groups.map((g) => {
    const r = donationRecord(g.id);
    return [
      g.name,
      d.date,
      r.time,
      donationRecordSum(r).toFixed(2),
      r.other,
      ...DONATION_COINS.map((k) => r.coins[k] || 0),
      ...DONATION_BILLS.map((k) => r.bills[k] || 0),
    ];
  });
  const esc = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
  const csv = '\uFEFF' + [head, ...rows].map((row) => row.map(esc).join(';')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `spenden_${d.date || new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
async function importLegacyDonationBackup(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    if (!donationsAreEditable()) throw new Error('Spendenerfassung ist gesperrt.');
    const obj = JSON.parse(await file.text());
    if (!Array.isArray(obj.groups)) throw new Error('Ungültiges Spenden-Backup.');
    const ok = await askConfirm(
      'Altes Spenden-Backup importieren?',
      `${obj.groups.length} Gruppen aus dem alten Spendenprogramm nach Reihenfolge auf die aktuellen Gruppen übertragen?`,
      'Importieren',
    );
    if (!ok) return;
    appSettings.donations.date = obj.mainDate || appSettings.donations.date || '';
    appSettings.donations.auditor1 = Array.isArray(obj.auditors) ? obj.auditors[0] || '' : '';
    appSettings.donations.auditor2 = Array.isArray(obj.auditors) ? obj.auditors[1] || '' : '';
    appSettings.donations.started = !!(
      appSettings.donations.date &&
      appSettings.donations.auditor1 &&
      appSettings.donations.auditor2
    );
    groups.forEach((g, i) => {
      const src = obj.groups[i];
      if (!src) return;
      const r = donationRecord(g.id);
      r.time = src.time || '';
      r.other = src.other || '';
      DONATION_COINS.forEach((k) => (r.coins[k] = parseInt(src.coins?.[k]) || 0));
      DONATION_BILLS.forEach((k) => (r.bills[k] = parseInt(src.bills?.[k]) || 0));
    });
    await saveToStorage();
    renderDonations();
    showToast('Altes Spenden-Backup übernommen.');
  } catch (err) {
    showToast(err.message || 'Spenden-Backup konnte nicht importiert werden.', '#e74c3c');
  } finally {
    event.target.value = '';
  }
}

function renderAllPersonTabs() {
  updateNavCounts();
  renderPersonCategory('sternsinger');
  renderPersonCategory('begleiter');
  renderPersonCategory('mittagessen');
  renderHelpers();
  renderMealRequirements();
  updateAllDataTable();
  renderStreetAssignments();
  renderHouseRegistrations();
  renderPrintCenter();
  renderArchive();
  if (document.getElementById('donations-tab')?.classList.contains('active')) renderDonations();
}

function changeSortDataList(field) {
  if (sortOrder.dataList === field) {
    sortDirection.dataList = sortDirection.dataList === 'asc' ? 'desc' : 'asc';
  } else {
    sortOrder.dataList = field;
    sortDirection.dataList = 'asc';
  }
  updateDataList();
}

function toggleSortDirectionDataList() {
  sortDirection.dataList = sortDirection.dataList === 'asc' ? 'desc' : 'asc';
  updateDataList();
}

function changeSortTable(field) {
  if (sortOrder.allDataTable === field) {
    sortDirection.allDataTable = sortDirection.allDataTable === 'asc' ? 'desc' : 'asc';
  } else {
    sortOrder.allDataTable = field;
    sortDirection.allDataTable = 'asc';
  }
  updateAllDataTable();
}

function applyRoleUi() {
  const allowedByRole = {
    superadmin: null,
    verwaltung: new Set([
      'overview-tab',
      'groups-tab',
      'streets-tab',
      'houses-tab',
      'print-tab',
      'new-person-tab',
      'sternsinger-tab',
      'begleiter-tab',
      'mittagessen-tab',
      'helpers-tab',
      'all-persons-tab',
      'settings-tab',
    ]),
    spenden: new Set(['donations-tab', 'settings-tab']),
  };
  const allowed = allowedByRole[CURRENT_ROLE];
  document.querySelectorAll('.nav-menu-panel .tab').forEach((btn) => {
    const tab = btn.dataset.tab;
    btn.classList.toggle('role-hidden', !!allowed && !allowed.has(tab));
  });
  document.body.dataset.role = CURRENT_ROLE;
  document.querySelectorAll('.nav-shortcut').forEach((btn) => {
    const donationShortcut = btn.classList.contains('donation-mobile-shortcut');
    const spendenSettings = btn.classList.contains('spenden-settings-shortcut');
    if (CURRENT_ROLE === 'spenden') {
      btn.classList.toggle('role-hidden', !(donationShortcut || spendenSettings));
    } else {
      btn.classList.toggle('role-hidden', donationShortcut || spendenSettings);
    }
  });

  const userCard = document.getElementById('userManagementCard');
  if (userCard) userCard.classList.toggle('role-hidden', CURRENT_ROLE !== 'superadmin');
  const smtpCard = document.getElementById('smtpSettingsCard');
  if (smtpCard) smtpCard.classList.toggle('role-hidden', CURRENT_ROLE !== 'superadmin');
  const rolloverButton = document.getElementById('actionRolloverButton');
  if (rolloverButton) rolloverButton.hidden = CURRENT_ROLE !== 'superadmin';
  const rolloverHint = document.getElementById('actionRolloverRoleHint');
  if (rolloverHint) rolloverHint.hidden = CURRENT_ROLE !== 'verwaltung';
  if (CURRENT_ROLE === 'spenden')
    document.querySelectorAll('#settings-tab .settings-card').forEach((card) => {
      if (card.id !== 'accountPasswordCard') card.classList.add('role-hidden');
    });
  if (CURRENT_ROLE === 'superadmin') loadUserAccounts();
}
async function loadOwnAccount() {
  const input = document.getElementById('ownAccountEmail');
  if (!input) return;
  try {
    const r = await fetch('/api/account', { cache: 'no-store' });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Konto konnte nicht geladen werden.');
    input.value = data.email || '';
  } catch (_err) {}
}
async function updateOwnAccountEmail() {
  const email = document.getElementById('ownAccountEmail')?.value.trim() || '';
  const password = document.getElementById('ownEmailPassword')?.value || '';
  if (!password) {
    showToast('Bitte aktuelles Passwort zur Bestätigung eingeben.', '#e74c3c');
    return;
  }
  try {
    const r = await fetch('/api/account/email', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'E-Mail konnte nicht gespeichert werden.');
    document.getElementById('ownEmailPassword').value = '';
    showToast(email ? 'E-Mail-Adresse gespeichert.' : 'E-Mail-Adresse entfernt.');
    if (CURRENT_ROLE === 'superadmin') loadUserAccounts();
  } catch (err) {
    showToast(err.message || 'E-Mail konnte nicht gespeichert werden.', '#e74c3c');
  }
}
async function loadUserAccounts() {
  if (CURRENT_ROLE !== 'superadmin') return;
  const el = document.getElementById('userAccountsList');
  if (!el) return;
  try {
    const r = await fetch('/api/users', { cache: 'no-store' });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Benutzer konnten nicht geladen werden.');
    el.innerHTML = (data.users || [])
      .map(
        (u) =>
          `<div class="user-account-row user-account-modern"><div class="user-account-name"><strong>${escapeHtml(u.username)}</strong><span>${escapeHtml(data.roles?.[u.role] || u.role)}</span></div><div class="form-group"><label>Reset-E-Mail</label><input type="email" id="email_${escapeHtml(u.username)}" value="${escapeHtml(u.email || '')}" placeholder="name@beispiel.de"></div><button type="button" class="btn btn-secondary btn-compact" onclick="saveUserEmail('${escapeHtml(u.username)}')">E-Mail speichern</button><div class="form-group"><label>Neues Passwort</label><input type="password" id="reset_${escapeHtml(u.username)}" placeholder="mindestens 8 Zeichen"></div><button type="button" class="btn btn-secondary btn-compact" onclick="resetUserPassword('${escapeHtml(u.username)}')">Passwort setzen</button></div>`,
      )
      .join('');
  } catch (err) {
    el.innerHTML = `<div class="warning-box">${escapeHtml(err.message || 'Benutzer konnten nicht geladen werden.')}</div>`;
  }
}
async function saveUserEmail(username) {
  const input = document.getElementById('email_' + username);
  const email = input?.value.trim() || '';
  try {
    const r = await fetch('/api/users/' + encodeURIComponent(username) + '/email', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'E-Mail konnte nicht gespeichert werden.');
    showToast('E-Mail für ' + username + ' gespeichert.');
  } catch (err) {
    showToast(err.message || 'E-Mail konnte nicht gespeichert werden.', '#e74c3c');
  }
}
async function resetUserPassword(username) {
  const input = document.getElementById('reset_' + username);
  const pw = input?.value || '';
  if (pw.length < 8) {
    showToast('Mindestens 8 Zeichen.', '#e74c3c');
    return;
  }
  const ok = await askConfirm(
    'Benutzerpasswort ändern?',
    `Neues Passwort für ${username} setzen?`,
    'Passwort setzen',
  );
  if (!ok) return;
  try {
    const r = await fetch('/api/users/' + encodeURIComponent(username) + '/password', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newPassword: pw }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Änderung fehlgeschlagen.');
    input.value = '';
    showToast('Passwort aktualisiert.');
  } catch (err) {
    showToast(err.message || 'Änderung fehlgeschlagen.', '#e74c3c');
  }
}

function setSmtpStatus(configured) {
  const badge = document.getElementById('smtpStatusBadge');
  if (!badge) return;
  badge.textContent = configured ? 'E-Mail-Versand eingerichtet' : 'Nicht eingerichtet';
  badge.classList.toggle('smtp-status-on', !!configured);
  badge.classList.toggle('smtp-status-off', !configured);
}
async function loadSmtpSettings() {
  if (CURRENT_ROLE !== 'superadmin') return;
  try {
    const r = await fetch('/api/smtp-settings', { cache: 'no-store' });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'SMTP-Einstellungen konnten nicht geladen werden.');
    const values = {
      smtpHost: d.host || '',
      smtpPort: d.port || 587,
      smtpUsername: d.username || '',
      smtpFromAddress: d.fromAddress || '',
      smtpSecurity: d.security || 'starttls',
      smtpAppBaseUrl: d.appBaseUrl || '',
      smtpResetTtl: d.resetTokenTtlMinutes || 30,
    };
    Object.entries(values).forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el) el.value = val;
    });
    const pw = document.getElementById('smtpPassword');
    if (pw) pw.value = '';
    const hint = document.getElementById('smtpPasswordHint');
    if (hint)
      hint.textContent = d.passwordSet
        ? 'Ein Passwort ist gespeichert. Leer lassen, um es beizubehalten.'
        : 'Noch kein Passwort gespeichert.';
    const ownMail = document.getElementById('ownAccountEmail')?.value || '';
    const test = document.getElementById('smtpTestRecipient');
    if (test && !test.value && ownMail) test.value = ownMail;
    setSmtpStatus(d.configured);
  } catch (err) {
    setSmtpStatus(false);
    showToast(err.message || 'SMTP-Einstellungen konnten nicht geladen werden.', '#e74c3c');
  }
}
async function saveSmtpSettings() {
  const payload = {
    host: document.getElementById('smtpHost')?.value.trim() || '',
    port: document.getElementById('smtpPort')?.value || '587',
    username: document.getElementById('smtpUsername')?.value.trim() || '',
    password: document.getElementById('smtpPassword')?.value || '',
    fromAddress: document.getElementById('smtpFromAddress')?.value.trim() || '',
    security: document.getElementById('smtpSecurity')?.value || 'starttls',
    appBaseUrl: document.getElementById('smtpAppBaseUrl')?.value.trim() || '',
    resetTokenTtlMinutes: document.getElementById('smtpResetTtl')?.value || '30',
  };
  try {
    const r = await fetch('/api/smtp-settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'SMTP-Einstellungen konnten nicht gespeichert werden.');
    document.getElementById('smtpPassword').value = '';
    setSmtpStatus(d.configured);
    showToast(
      d.configured
        ? 'SMTP gespeichert – E-Mail-Versand ist eingerichtet.'
        : 'SMTP gespeichert, aber Host/Absender fehlen noch.',
    );
    await loadSmtpSettings();
  } catch (err) {
    showToast(err.message || 'SMTP-Einstellungen konnten nicht gespeichert werden.', '#e74c3c');
  }
}
async function sendSmtpTestMail() {
  const recipient = document.getElementById('smtpTestRecipient')?.value.trim() || '';
  if (!recipient) {
    showToast('Bitte eine Empfänger-E-Mail-Adresse eingeben.', '#e74c3c');
    return;
  }
  try {
    const r = await fetch('/api/smtp-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipient }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Test-E-Mail konnte nicht gesendet werden.');
    showToast(d.message || 'Test-E-Mail wurde versendet.');
  } catch (err) {
    showToast(err.message || 'Test-E-Mail konnte nicht gesendet werden.', '#e74c3c');
  }
}

function switchTab(e, tabId) {
  activateTab(tabId);
}

function activateTab(tabId) {
  ensureAppSettings();
  const roleTabs =
    CURRENT_ROLE === 'spenden'
      ? new Set(['donations-tab', 'settings-tab'])
      : CURRENT_ROLE === 'verwaltung'
        ? new Set([
            'overview-tab',
            'groups-tab',
            'streets-tab',
            'houses-tab',
            'print-tab',
            'new-person-tab',
            'sternsinger-tab',
            'begleiter-tab',
            'mittagessen-tab',
            'helpers-tab',
            'all-persons-tab',
            'settings-tab',
          ])
        : null;
  if (roleTabs && !roleTabs.has(tabId)) tabId = CURRENT_ROLE === 'spenden' ? 'donations-tab' : 'groups-tab';
  if (tabId === 'houses-tab' && appSettings.houseEnabled === false) {
    showToast('Hausanmeldungen sind in den Einstellungen deaktiviert.', '#e67e22');
    tabId = 'settings-tab';
  }
  document.querySelectorAll('.tab-content').forEach((t) => t.classList.remove('active'));
  document.querySelectorAll('.nav-menu-panel .tab').forEach((t) => {
    t.classList.remove('active');
    t.removeAttribute('aria-current');
  });
  const target = document.getElementById(tabId);
  const button = document.querySelector(`.nav-menu-panel .tab[data-tab="${tabId}"]`);
  if (!target) return;
  target.classList.add('active');
  button?.classList.add('active');
  button?.setAttribute('aria-current', 'page');
  const labels = {
    'overview-tab': 'Übersicht',
    'groups-tab': 'Gruppen & Rollen',
    'new-person-tab': 'Neue Person',
    'sternsinger-tab': 'Sternsinger',
    'begleiter-tab': 'Begleiter',
    'mittagessen-tab': 'Mittagessen',
    'helpers-tab': 'Helfer',
    'streets-tab': 'Straßen & Routen',
    'houses-tab': 'Hausanmeldungen',
    'print-tab': 'Druckcenter',
    'all-persons-tab': 'Personen',
    'donations-tab': 'Spenden',
    'settings-tab': 'Einstellungen',
  };
  const current = document.getElementById('currentSectionLabel');
  if (current) current.textContent = labels[tabId] || 'Sternsinger Verwaltung';
  closeNavMenu();

  if (tabId === 'sternsinger-tab') renderPersonCategory('sternsinger');
  if (tabId === 'begleiter-tab') renderPersonCategory('begleiter');
  if (tabId === 'mittagessen-tab') {
    renderPersonCategory('mittagessen');
    renderMealRequirements();
  }
  if (tabId === 'helpers-tab') renderHelpers();
  if (tabId === 'streets-tab') renderStreetAssignments();
  if (tabId === 'houses-tab') {
    renderHouseRegistrations();
    if (byId('house-map-panel').classList.contains('active')) renderHouseMap();
    if (matchMedia('(pointer:fine)').matches)
      setTimeout(() => document.getElementById('houseVorname')?.focus(), 40);
  }
  if (tabId === 'print-tab') renderPrintCenter();
  if (tabId === 'donations-tab') renderDonations();
  if (tabId === 'settings-tab') {
    renderSettings();
    showSettingsPanel();
  }
  if (tabId === 'overview-tab') renderOverview();
  syncNavigation(tabId);
  if (tabId === 'groups-tab') {
    renderGroups();
    updateDataList();
  }
  if (tabId === 'all-persons-tab') updateAllDataTable();
  if (tabId === 'new-person-tab') {
    syncNewPersonCategoryUi();
  }
  window.scrollTo(0, 0);
}

function toggleNavMenu() {
  const panel = document.getElementById('navMenuPanel');
  const trigger = document.getElementById('navMenuTrigger');

  if (!panel) return;
  const open = !panel.classList.contains('open');
  panel.classList.toggle('open', open);
  if (open) panel.querySelector('.nav-close').focus();
  document.querySelector('.work-area').inert = open;
  trigger?.setAttribute('aria-expanded', open ? 'true' : 'false');
}

function closeNavMenu() {
  document.querySelector('.work-area').inert = false;
  if (document.getElementById('navMenuPanel')?.classList.contains('open'))
    document.getElementById('navMenuTrigger')?.focus();
  document.getElementById('navMenuPanel')?.classList.remove('open');
  document.getElementById('navMenuTrigger')?.setAttribute('aria-expanded', 'false');
}
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeNavMenu();
});

function assignmentCategoryForRow(row) {
  if (row === 'Begleiter') return 'begleiter';
  if (row === 'Mittagessen') return 'mittagessen';
  return 'sternsinger';
}

function refreshPersonGroupId(personId) {
  const person = people.find((p) => p.id === personId);
  if (!person) return;
  const group = groups.find((g) => {
    ensureGroupCellsStructure(g);
    return ROWS.some((row) => (g.cells[row] || []).includes(personId));
  });
  person.groupId = group?.id || null;
}

function removePersonFromAllGroupSlots(personId) {
  groups.forEach((g) => {
    ensureGroupCellsStructure(g);
    ROWS.forEach((row) => {
      g.cells[row] = (g.cells[row] || []).filter((id) => id !== personId);
    });
  });
  refreshPersonGroupId(personId);
}

function removePersonRoleSlots(personId, role) {
  groups.forEach((g) => {
    ensureGroupCellsStructure(g);
    ROWS.forEach((row) => {
      if (assignmentCategoryForRow(row) === role)
        g.cells[row] = (g.cells[row] || []).filter((id) => id !== personId);
    });
  });
  refreshPersonGroupId(personId);
}

function openPersonAssignment(groupId, row) {
  const group = groups.find((g) => g.id === groupId);
  if (!group || !ROWS.includes(row)) return;
  assignmentTarget = { groupId, row };
  const title = document.getElementById('assignPersonTitle');
  if (title) title.textContent = `Person auswählen – ${group.name} · ${row}`;
  const search = document.getElementById('assignPersonSearch');
  if (search) search.value = '';
  renderAssignmentCandidates();
  document.getElementById('assignPersonModal')?.classList.add('active');
  setTimeout(() => search?.focus(), 50);
}

function closePersonAssignment() {
  document.getElementById('assignPersonModal')?.classList.remove('active');
  assignmentTarget = null;
}

function renderAssignmentCandidates() {
  const list = document.getElementById('assignPersonList');
  if (!list || !assignmentTarget) return;
  const category = assignmentCategoryForRow(assignmentTarget.row);
  const term = (document.getElementById('assignPersonSearch')?.value || '').trim().toLowerCase();
  const rows = people
    .filter((p) => hasRole(p, category))
    .filter(
      (p) =>
        !term || `${p.vorname || ''} ${p.nachname || ''} ${p.adresse || ''}`.toLowerCase().includes(term),
    )
    .sort((a, b) => {
      const aa = a.groupId ? 1 : 0,
        bb = b.groupId ? 1 : 0;
      return (
        aa - bb ||
        `${a.nachname || ''} ${a.vorname || ''}`.localeCompare(`${b.nachname || ''} ${b.vorname || ''}`, 'de')
      );
    });
  if (!rows.length) {
    list.innerHTML = '<div class="schedule-empty">Keine passende Person gefunden.</div>';
    return;
  }
  list.innerHTML = rows
    .map((p) => {
      const groupName = p.groupId
        ? groups.find((g) => g.id === p.groupId)?.name || 'zugewiesen'
        : 'nicht zugewiesen';
      return `<button type="button" class="assignment-candidate" onclick="assignPersonToTarget('${p.id}')"><span><span class="assignment-candidate-name">${fullName(p)}</span>${warnings(p)}<span class="assignment-candidate-meta">${escapeHtml(p.adresse || 'Keine Adresse')}</span></span><span class="assignment-candidate-status">${escapeHtml(groupName)}</span></button>`;
    })
    .join('');
}

async function assignPersonToTarget(personId) {
  if (!assignmentTarget) return;
  const { groupId, row } = assignmentTarget;
  const group = groups.find((g) => g.id === groupId);
  const person = people.find((p) => p.id === personId);
  if (!group || !person) return;
  ensureGroupCellsStructure(group);
  const requiredRole = assignmentCategoryForRow(row);
  if (!hasRole(person, requiredRole)) return;
  const currentId = (group.cells[row] || [])[0] || null;
  if (currentId === personId) {
    closePersonAssignment();
    return;
  }
  const currentPerson = currentId ? people.find((p) => p.id === currentId) : null;
  if (currentPerson) {
    const ok = await askConfirm(
      'Platz neu besetzen?',
      `${row} ist aktuell mit ${currentPerson.vorname} ${currentPerson.nachname} besetzt. Durch ${person.vorname} ${person.nachname} ersetzen?`,
      'Ersetzen',
    );
    if (!ok) return;
  }
  if (person.groupId && person.groupId !== groupId) {
    const oldGroup = groups.find((g) => g.id === person.groupId);
    const ok = await askConfirm(
      'Person verschieben?',
      `${person.vorname} ${person.nachname} ist bereits ${oldGroup ? 'in ' + oldGroup.name : 'einer anderen Gruppe'} zugewiesen. Beim Verschieben werden ihre bisherigen Gruppenrollen dort entfernt.`,
      'Verschieben',
    );
    if (!ok) return;
    removePersonFromAllGroupSlots(personId);
  } else {
    removePersonRoleSlots(personId, requiredRole);
  }
  if (currentPerson) {
    group.cells[row] = (group.cells[row] || []).filter((id) => id !== currentPerson.id);
    refreshPersonGroupId(currentPerson.id);
  }
  group.cells[row] = [personId];
  refreshPersonGroupId(personId);
  saveToStorage();
  closePersonAssignment();
  updateDataList();
  renderGroups();
  renderAllPersonTabs();
  showToast(`${person.vorname} ${person.nachname} zugeordnet!`);
}

async function changeAdminPassword() {
  const current = document.getElementById('currentAdminPassword')?.value || '';
  const next = document.getElementById('newAdminPassword')?.value || '';
  const repeat = document.getElementById('repeatAdminPassword')?.value || '';
  if (!current || !next || !repeat) {
    showToast('Bitte alle Passwortfelder ausfüllen.', '#e74c3c');
    return;
  }
  if (next.length < 8) {
    showToast('Das neue Passwort muss mindestens 8 Zeichen lang sein.', '#e74c3c');
    return;
  }
  if (next !== repeat) {
    showToast('Die neuen Passwörter stimmen nicht überein.', '#e74c3c');
    return;
  }
  const ok = await askConfirm(
    'Passwort ändern?',
    'Das neue Passwort gilt ab der nächsten Anmeldung. Fortfahren?',
    'Passwort ändern',
  );
  if (!ok) return;
  try {
    const response = await fetch('/api/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: current, newPassword: next }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Passwort konnte nicht geändert werden.');
    ['currentAdminPassword', 'newAdminPassword', 'repeatAdminPassword'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    showToast('Passwort wurde geändert!');
  } catch (err) {
    showToast(err.message || 'Passwort konnte nicht geändert werden.', '#e74c3c');
  }
}

const groupPrintStyles = `
            .photo-warning{display:block;width:fit-content;margin-top:.7mm;border:1px solid currentColor;border-radius:1mm;padding:.25mm 1mm;color:#981b23;font-size:8pt;line-height:1.2;font-weight:800}
            tr,.meeting-summary>div{break-inside:avoid}
            .meeting-summary{margin:2mm 0;font-size:9pt;line-height:1.4;overflow-wrap:anywhere;break-before:avoid}
            .meeting-summary strong{display:block;color:#80570f;break-after:avoid}
            .meeting-summary time{white-space:nowrap;font-weight:700;margin-right:1.5mm;font-variant-numeric:tabular-nums}
        `;

function printSingleGroup(groupId) {
  const group = groups.find((g) => g.id === groupId);
  if (group) printGroups(group);
}

function printGroups(singleGroup = null) {
  const selectedGroups = singleGroup ? [singleGroup] : groups;
  if (selectedGroups.length === 0) {
    showToast('Bitte erstellen Sie zuerst Gruppen!', '#e74c3c');
    return;
  }
  const w = window.open();
  const printDate = new Date().toLocaleDateString('de-DE');
  const showHouses = appSettings.houseEnabled !== false;
  const houseRowsAll = showHouses ? houseRows() : [];
  const roleIsSternsinger = (row) =>
    row === 'Sternträger' ||
    row === 'Sternhüter' ||
    row.includes('Kaspar') ||
    row.includes('Melchior') ||
    row.includes('Balthasar');
  const fmtPerson = (p) => {
    const nutrition = hasRole(p, 'sternsinger') ? foodLabel(p.ernaehrung) || '—' : '—';
    const allergies = hasRole(p, 'sternsinger') ? (p.unvertraeglichkeiten || '').trim() || '—' : '—';
    const noteParts = [];
    if ((p.info || '').trim()) noteParts.push(p.info.trim());
    if (hasRole(p, 'sternsinger') && (p.sternsingerNotiz || '').trim())
      noteParts.push(p.sternsingerNotiz.trim());
    return { nutrition, allergies, note: noteParts.join(' · ') || '—' };
  };
  const title = singleGroup ? escapeHtml(singleGroup.name) : 'Sternsinger – Gruppen-Einsatzblätter';
  w.document.write(`<html><head><title>${title}</title><style>
                @page{size:A4 landscape;margin:7mm}
                ${groupPrintStyles}
                *{box-sizing:border-box}
                body{font-family:Inter,"Segoe UI",Arial,sans-serif;margin:0;background:#fff;color:#1f2933;-webkit-print-color-adjust:exact;print-color-adjust:exact}
                .page{width:100%;min-height:190mm;page-break-after:always;break-after:page;display:flex;flex-direction:column;gap:4mm}
                .page:last-child{page-break-after:auto;break-after:auto}
                .head{display:grid;grid-template-columns:1fr auto;align-items:end;gap:8mm;border-bottom:2px solid #9b6a12;padding:0 0 3mm}
                .eyebrow{font-size:8pt;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#9b6a12;margin-bottom:1mm}
                h1{font-size:22pt;line-height:1;margin:0;color:#171717;letter-spacing:-.03em}
                .meta{text-align:right;font-size:8pt;color:#667085;line-height:1.5}
                .roster,.house-page table{width:100%;border-collapse:separate;border-spacing:0;border:1px solid #d9dee5;border-radius:3mm;overflow:hidden;table-layout:fixed}
                .roster th,.house-page th{background:#252b33;color:#fff;font-size:8pt;text-transform:uppercase;letter-spacing:.04em;padding:2.2mm 2.4mm;text-align:left}
                .roster td,.house-page td{font-size:8.4pt;line-height:1.25;padding:2mm 2.4mm;border-top:1px solid #e5e7eb;vertical-align:top;overflow-wrap:anywhere}
                .roster tbody tr:nth-child(even),.house-page tbody tr:nth-child(even){background:#f8fafc}
                .role{font-weight:800;color:#80570f}
                .name{font-weight:750;color:#111827}.sub{display:block;color:#667085;font-size:7.4pt;margin-top:.6mm}
                .diet{font-weight:700;color:#7a4f00}.allergy{color:#a33a2b;font-weight:650}
                .empty{color:#98a2b3;font-style:italic}
                .details{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr) minmax(0,1fr);gap:3mm;align-items:stretch;overflow-wrap:anywhere}
                .card{border:1px solid #d9dee5;border-radius:3mm;padding:3mm;background:#fff;min-height:31mm}
                .card h2{font-size:8pt;text-transform:uppercase;letter-spacing:.08em;color:#80570f;margin:0 0 2mm}
                .line{font-size:8.2pt;line-height:1.35;margin:.7mm 0}.line strong{color:#344054}
                .route{font-size:9pt;font-weight:700;line-height:1.4}
                .write{display:grid;grid-template-columns:auto 1fr;gap:2mm;align-items:end;margin:2mm 0;font-size:8.2pt}.write span:last-child{border-bottom:1px solid #7b8490;min-height:4mm}
                .footer{margin-top:auto;border-top:1px solid #e5e7eb;padding-top:2mm;display:flex;justify-content:space-between;font-size:7.4pt;color:#7a8490}
                .house-page{display:block;min-height:0}
                .house-page .header{border-bottom:2px solid #9b6a12;padding-bottom:3mm;margin-bottom:4mm}
                .house-page .header-title{font-size:10pt;font-weight:700;color:#80570f}
                .house-page .header-subtitle{font-size:20pt;font-weight:750}
                .house-page .footer{margin-top:4mm}
            </style></head><body>`);

  selectedGroups.forEach((g, groupIdx) => {
    ensureGroupCellsStructure(g);
    ensureGroupExtraFields(g);
    const houseCount = houseRowsAll.filter((h) => h.groupId === g.id).length;
    const houseMeta = showHouses ? ` · ${houseCount} Hausanmeldung${houseCount === 1 ? '' : 'en'}` : '';
    const houseLine = showHouses
      ? `<div class="line"><strong>Hausanmeldungen:</strong> ${houseCount || 'keine'}</div>`
      : '';
    const rows = ROWS.map((row) => {
      const ids = (g.cells[row] || []).filter((id) => {
        const p = people.find((x) => x.id === id);
        if (!p) return false;
        if (row === 'Begleiter') return hasRole(p, 'begleiter');
        if (row === 'Mittagessen') return hasRole(p, 'mittagessen');
        if (roleIsSternsinger(row)) return hasRole(p, 'sternsinger');
        return true;
      });
      if (!ids.length)
        return `<tr><td class="role">${escapeHtml(row)}</td><td colspan="4" class="empty">Nicht besetzt</td></tr>`;
      return ids
        .map((id, idx) => {
          const p = people.find((x) => x.id === id);
          const x = fmtPerson(p);
          const food = hasRole(p, 'sternsinger')
            ? `<span class="diet">${escapeHtml(x.nutrition)}</span>${x.allergies !== '—' ? `<span class="sub allergy">${escapeHtml(x.allergies)}</span>` : '<span class="sub">Keine Angabe</span>'}`
            : '—';
          return `<tr><td class="role">${idx === 0 ? escapeHtml(row) : ''}</td><td><span class="name">${escapeHtml(p.vorname)} ${escapeHtml(p.nachname)}</span>${photoWarningHtml(p)}<span class="sub">${escapeHtml(p.adresse || '—')}</span></td><td>${escapeHtml(p.tel || '—')}</td><td>${food}</td><td>${escapeHtml(x.note)}</td></tr>`;
        })
        .join('');
    }).join('');
    const church = escapeHtml(appSettings.kirche || '—');
    const footer = singleGroup ? title : `Gruppe ${groupIdx + 1} von ${selectedGroups.length}`;
    w.document.write(`<section class="page">
                    <div class="head"><div><div class="eyebrow">Sternsinger · Einsatzblatt</div><h1>${escapeHtml(g.name)}</h1></div><div class="meta">${printDate}<br>${countGroupPersons(g)} Einträge${houseMeta}</div></div>
                    <table class="roster"><colgroup><col><col><col><col><col></colgroup><thead><tr><th>Rolle</th><th>Name / Adresse</th><th>Telefon</th><th>Ernährung / Allergien</th><th>Hinweise</th></tr></thead><tbody>${rows}</tbody></table>
                    <div class="details">
                        <div class="card">
                            <h2>${showHouses ? 'Route &amp; Besuche' : 'Route'}</h2>
                            <div class="route">${escapeHtml(groupStreetSummaryPlain(g) || 'Noch keine Straßen zugeordnet')}</div>
                            ${meetingSummaryHtml(g)}
                            ${houseLine}
                        </div>
                        <div class="card"><h2>Termine</h2><div class="line"><strong>Kleiderausgabe:</strong><br>${formatDateDE(g.extra.kleiderDatum) || '—'} ${g.extra.kleiderZeit ? '· ' + escapeHtml(g.extra.kleiderZeit) + ' Uhr' : ''}<br>${church}</div><div class="line"><strong>Gottesdienst:</strong><br>${formatDateDE(g.extra.gdDatum) || '—'} ${g.extra.gdZeit ? '· ' + escapeHtml(g.extra.gdZeit) + ' Uhr' : ''}<br>${church}</div></div>
                        <div class="card"><h2>Einsatz & Rückgabe</h2><div class="write"><span>Start:</span><span>${escapeHtml(g.extra.gestartetUm || '')}</span></div><div class="write"><span>Zurück:</span><span>${escapeHtml(g.extra.zurueckUm || '')}</span></div><div class="write"><span>Spende:</span><span>${escapeHtml(g.extra.spendenErgebnis || '')}</span></div><div class="write"><span>Geprüft:</span><span>${escapeHtml(g.extra.geprueftVon || '')}</span></div></div>
                    </div>
                    <div class="footer"><span>Sternsinger Verwaltung</span><span>${footer}</span></div>
                </section>`);
  });
  if (singleGroup && showHouses) w.document.write(housePrintPageHtml(singleGroup));
  w.document.write(`</body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 120);
}

function helperPrintBaseCss(orientation = 'portrait', margin = 12) {
  const pageHeight = (orientation === 'portrait' ? 297 : 210) - 2 * margin - 3;
  return `@page{size:A4 ${orientation};margin:${margin}mm}*{box-sizing:border-box}body{font-family:Inter,"Segoe UI",Arial,sans-serif;color:#20262e;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}.page{page-break-after:always;min-height:${pageHeight}mm;display:flex;flex-direction:column}.page:last-child{page-break-after:auto}.eyebrow{font-size:8pt;text-transform:uppercase;letter-spacing:.12em;color:#9b6a12;font-weight:800}.date-title{overflow-wrap:anywhere;font-size:25pt;line-height:1.05;margin:2mm 0 2mm;letter-spacing:-.035em}.sub{font-size:9pt;color:#667085;margin-bottom:5mm}.person-title{font-size:23pt;margin:2mm 0 1mm;letter-spacing:-.035em}.contact{font-size:9pt;color:#667085;margin-bottom:5mm}table{width:100%;border-collapse:collapse;table-layout:fixed}th{background:#252b33;color:white;font-size:8pt;text-transform:uppercase;letter-spacing:.04em;text-align:left;padding:2.5mm}td{font-size:9pt;line-height:1.3;padding:2.6mm 2.5mm;border-bottom:1px solid #e5e7eb;vertical-align:top;overflow-wrap:anywhere}tbody tr:nth-child(even){background:#f8fafc}.foot{margin-top:auto;padding-top:4mm;border-top:1px solid #e5e7eb;color:#7a8490;font-size:8pt;display:flex;justify-content:space-between}.muted{color:#8a939e}`;
}

function printHelpersByTask() {
  const assignments = getHelperAssignments();
  if (!assignments.length) {
    showToast('Keine Helfereinsätze vorhanden!', '#e74c3c');
    return;
  }
  const grouped = groupHelperAssignmentsByDate(assignments);
  const w = window.open();
  w.document.write(
    `<html><head><title>Helfer-Einsatzplan</title><style>${helperPrintBaseCss()}</style></head><body>`,
  );
  grouped.forEach(([date, rows], index) => {
    w.document.write(
      `<section class="page"><div class="eyebrow">Sternsinger · Helfer-Einsatzplan</div><h1 class="date-title">${escapeHtml(formatHelperDayHeading(date))}</h1><div class="sub">${rows.length} Einsatz${rows.length === 1 ? '' : 'e'} an diesem Tag</div><table><colgroup><col style="width:15%"><col style="width:22%"><col style="width:25%"><col style="width:23%"><col style="width:15%"></colgroup><thead><tr><th>Zeit</th><th>Aufgabe</th><th>Präzisierung</th><th>Helfer</th><th>Telefon</th></tr></thead><tbody>${rows.map(({ helper, task }) => `<tr><td><strong>${escapeHtml(task.von || '—')}</strong>${task.bis ? ` – ${escapeHtml(task.bis)}` : ''}</td><td><strong>${escapeHtml(task.name || 'Sonstiges')}</strong></td><td>${escapeHtml(task.detail || '—')}</td><td>${escapeHtml(helper.vorname)} ${escapeHtml(helper.nachname)}</td><td>${escapeHtml(helper.tel || '—')}</td></tr>`).join('')}</tbody></table><div class="foot"><span>Sternsinger Verwaltung</span><span>Tag ${index + 1} von ${grouped.length}</span></div></section>`,
    );
  });
  w.document.write('</body></html>');
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 100);
}

function printHelpersSimple() {
  const helpers = people
    .filter((p) => hasRole(p, 'helfer'))
    .sort((a, b) =>
      `${a.vorname} ${a.nachname}`.localeCompare(`${b.vorname} ${b.nachname}`, 'de', { sensitivity: 'base' }),
    );
  if (!helpers.length) {
    showToast('Keine Helfer vorhanden!', '#e74c3c');
    return;
  }
  const w = window.open();
  w.document.write(
    `<html><head><title>Helferliste</title><style>${helperPrintBaseCss('landscape', 10)}</style></head><body><section class="page"><div class="eyebrow">Sternsinger Verwaltung · Helferliste</div><h1 class="person-title">Alle Helfer</h1><div class="sub">${helpers.length} Helfer · ohne Tätigkeiten</div><table><thead><tr><th>Name</th><th>Adresse</th><th>Telefon</th><th>Hinweise</th></tr></thead><tbody>${helpers.map((h) => `<tr><td><strong>${escapeHtml(h.vorname)} ${escapeHtml(h.nachname)}</strong></td><td>${escapeHtml(h.adresse || '—')}</td><td>${escapeHtml(h.tel || '—')}</td><td>${escapeHtml(h.info || '—')}</td></tr>`).join('')}</tbody></table><div class="foot"><span>Sternsinger Verwaltung</span><span>${helpers.length} Helfer</span></div></section></body></html>`,
  );
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 100);
}

function printHelpersWithTasksRows() {
  const helpers = people
    .filter((p) => hasRole(p, 'helfer'))
    .sort((a, b) =>
      `${a.vorname} ${a.nachname}`.localeCompare(`${b.vorname} ${b.nachname}`, 'de', { sensitivity: 'base' }),
    );
  if (!helpers.length) {
    showToast('Keine Helfer vorhanden!', '#e74c3c');
    return;
  }
  ensureHelperTasks();
  const body = helpers
    .map((helper) => {
      const tasks = [...(helper.taetigkeiten || [])].sort((a, b) =>
        `${a.datum || '9999'}T${a.von || '99:99'}`.localeCompare(`${b.datum || '9999'}T${b.von || '99:99'}`),
      );
      if (!tasks.length) {
        return `<tr><td><strong>${escapeHtml(helper.vorname)} ${escapeHtml(helper.nachname)}</strong></td><td>${escapeHtml(helper.tel || '—')}</td><td>—</td><td>—</td><td><span class="muted">Kein Einsatz</span></td><td>—</td></tr>`;
      }
      return tasks
        .map(
          (task, index) =>
            `<tr>${index === 0 ? `<td rowspan="${tasks.length}" class="helper-identity"><strong>${escapeHtml(helper.vorname)} ${escapeHtml(helper.nachname)}</strong></td><td rowspan="${tasks.length}" class="helper-identity">${escapeHtml(helper.tel || '—')}</td>` : ''}<td>${escapeHtml([formatDateDE(task.datum), getHelperDayTitle(task.datum)].filter(Boolean).join(' – ') || '—')}</td><td>${escapeHtml(task.von || '—')}${task.bis ? ` – ${escapeHtml(task.bis)}` : ''}</td><td><strong>${escapeHtml(task.name || 'Sonstiges')}</strong></td><td>${escapeHtml(task.detail || '—')}</td></tr>`,
        )
        .join('');
    })
    .join('');
  const w = window.open();
  w.document.write(
    `<html><head><title>Helfer mit Tätigkeiten</title><style>${helperPrintBaseCss('landscape', 9)}.helper-identity{background:#f3f6f8;border-right:1px solid #dfe4e8;vertical-align:top}</style></head><body><section class="page"><div class="eyebrow">Sternsinger Verwaltung · Helfer</div><h1 class="person-title">Helfer mit Tätigkeiten</h1><div class="sub">Tätigkeiten stehen einzeln; jeder Helfer wird nur einmal benannt.</div><table><thead><tr><th>Helfer</th><th>Telefon</th><th>Datum</th><th>Zeit</th><th>Aufgabe</th><th>Präzisierung</th></tr></thead><tbody>${body}</tbody></table><div class="foot"><span>Sternsinger Verwaltung</span><span>${helpers.length} Helfer · ${getHelperAssignments().length} Einsätze</span></div></section></body></html>`,
  );
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 100);
}

function printSingleHelperSchedule() {
  const personId = document.getElementById('helperPrintPersonSelect')?.value;
  const helper = people.find((p) => p.id === personId && hasRole(p, 'helfer'));
  if (!helper) {
    showToast('Bitte einen Helfer auswählen!', '#e74c3c');
    return;
  }
  ensureHelperTasks();
  const assignments = (helper.taetigkeiten || []).map((task) => ({ helper, task }));
  if (!assignments.length) {
    showToast(`${helper.vorname} ${helper.nachname} hat noch keine Einsätze.`, '#e67e22');
    return;
  }
  const grouped = groupHelperAssignmentsByDate(assignments);
  const w = window.open();
  const dayBlocks = grouped
    .map(
      ([date, rows]) =>
        `<section class="personal-day"><h2>${escapeHtml(formatHelperDayHeading(date))}</h2><table><thead><tr><th>Zeit</th><th>Aufgabe</th><th>Präzisierung</th></tr></thead><tbody>${rows.map(({ task }) => `<tr><td><strong>${escapeHtml(task.von || '—')}</strong>${task.bis ? ` – ${escapeHtml(task.bis)}` : ''}</td><td><strong>${escapeHtml(task.name || 'Sonstiges')}</strong></td><td>${escapeHtml(task.detail || '—')}</td></tr>`).join('')}</tbody></table></section>`,
    )
    .join('');
  w.document.write(
    `<html><head><title>Einsatzplan – ${escapeHtml(helper.vorname)} ${escapeHtml(helper.nachname)}</title><style>${helperPrintBaseCss('portrait', 10)}.personal-sheet{min-height:0;display:block}.personal-day{margin-top:6mm;break-inside:avoid;page-break-inside:avoid}.personal-day h2{overflow-wrap:anywhere;font-size:15pt;margin:0 0 2mm;color:#8b5e0c;border-bottom:1px solid #d9c18f;padding-bottom:1.5mm}.personal-sheet .foot{margin-top:7mm}.personal-sheet table{table-layout:auto}.personal-sheet th,.personal-sheet td{padding:2mm 2.2mm}</style></head><body><section class="personal-sheet"><div class="eyebrow">Persönlicher Helfer-Einsatzplan</div><h1 class="person-title">${escapeHtml(helper.vorname)} ${escapeHtml(helper.nachname)}</h1><div class="contact">${escapeHtml(helper.tel || 'Keine Telefonnummer')} ${helper.adresse ? `· ${escapeHtml(helper.adresse)}` : ''}</div><div class="sub">${assignments.length} Einsatz${assignments.length === 1 ? '' : 'e'} an ${grouped.length} Tag${grouped.length === 1 ? '' : 'en'}</div>${dayBlocks}<div class="foot"><span>Sternsinger Verwaltung</span><span>${assignments.length} Einsätze · ${grouped.length} Tage</span></div></section></body></html>`,
  );
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 100);
}

function printCategoryList(category) {
  ensureHelperTasks();
  const labels = {
    sternsinger: 'Sternsinger',
    begleiter: 'Begleiter',
    mittagessen: 'Mittagessen',
    helfer: 'Helfer',
    all: 'Alle Personen',
  };
  const title = labels[category] || 'Personen';
  const rows = (category === 'all' ? [...people] : people.filter((p) => hasRole(p, category))).sort((a, b) =>
    `${a.vorname || ''} ${a.nachname || ''}`.localeCompare(`${b.vorname || ''} ${b.nachname || ''}`, 'de', {
      sensitivity: 'base',
    }),
  );
  if (!rows.length) {
    showToast(`Keine Einträge für ${title} vorhanden.`, '#e67e22');
    return;
  }
  const groupName = (p) => {
    if (category !== 'all' && category !== 'helfer')
      return groupForPersonRole(p.id, category)?.name || 'Nicht zugewiesen';
    return p.groupId
      ? groups.find((g) => g.id === p.groupId)?.name || 'Nicht zugewiesen'
      : 'Nicht zugewiesen';
  };
  const taskSummary = (p) =>
    (p.taetigkeiten || [])
      .map((t) => {
        const when = [formatDateDE(t.datum), t.von ? `${t.von}${t.bis ? '–' + t.bis : ''}` : '']
          .filter(Boolean)
          .join(' ');
        return `${t.name || 'Sonstiges'}${when ? ' · ' + when : ''}`;
      })
      .join('; ') || '—';
  let headers = [];
  let rowHtml = '';
  if (category === 'sternsinger') {
    headers = [
      'Name',
      'Gruppe',
      'Adresse',
      'Telefon',
      'Ernährung',
      'Allergien / Unverträglichkeiten',
      'Einverständnis',
      'Foto',
      'Nächstes Mal informieren',
      'Hinweise',
    ];
    rowHtml = rows
      .map(
        (p) =>
          `<tr><td><strong>${escapeHtml(p.vorname)} ${escapeHtml(p.nachname)}</strong></td><td>${escapeHtml(groupName(p))}</td><td>${escapeHtml(p.adresse || '—')}</td><td>${escapeHtml(p.tel || '—')}</td><td>${escapeHtml(foodLabel(p.ernaehrung) || '—')}</td><td>${escapeHtml((p.unvertraeglichkeiten || '').trim() || '—')}</td><td class="center">${p.einverstaendnis ? '' : '—'}</td><td>${p.fotoEinverstaendnis ? 'Ja' : photoWarningHtml(p)}</td><td class="center">${p.infoNaechsteAktion ? '' : '—'}</td><td>${escapeHtml([p.info, p.sternsingerNotiz].filter(Boolean).join(' · ') || '—')}</td></tr>`,
      )
      .join('');
  } else if (category === 'helfer') {
    headers = ['Name', 'Adresse', 'Telefon', 'Tätigkeiten', 'Hinweise'];
    rowHtml = rows
      .map(
        (p) =>
          `<tr><td><strong>${escapeHtml(p.vorname)} ${escapeHtml(p.nachname)}</strong></td><td>${escapeHtml(p.adresse || '—')}</td><td>${escapeHtml(p.tel || '—')}</td><td>${escapeHtml(taskSummary(p))}</td><td>${escapeHtml(p.info || '—')}</td></tr>`,
      )
      .join('');
  } else if (category === 'all') {
    headers = ['Name', 'Rollen', 'Gruppe', 'Adresse', 'Telefon', 'Hinweise'];
    rowHtml = rows
      .map(
        (p) =>
          `<tr><td><strong>${escapeHtml(p.vorname)} ${escapeHtml(p.nachname)}</strong></td><td>${escapeHtml(exportRoleLabel(p))}</td><td>${escapeHtml(groupName(p))}</td><td>${escapeHtml(p.adresse || '—')}</td><td>${escapeHtml(p.tel || '—')}</td><td>${escapeHtml(p.info || '—')}</td></tr>`,
      )
      .join('');
  } else {
    headers = ['Name', 'Gruppe', 'Adresse', 'Telefon', 'Hinweise'];
    rowHtml = rows
      .map(
        (p) =>
          `<tr><td><strong>${escapeHtml(p.vorname)} ${escapeHtml(p.nachname)}</strong></td><td>${escapeHtml(groupName(p))}</td><td>${escapeHtml(p.adresse || '—')}</td><td>${escapeHtml(p.tel || '—')}</td><td>${escapeHtml(p.info || '—')}</td></tr>`,
      )
      .join('');
  }
  const w = window.open();
  w.document.write(`<html><head><title>${escapeHtml(title)} – Druckliste</title><style>
                ${groupPrintStyles}
                @page{size:A4 landscape;margin:9mm}*{box-sizing:border-box}body{font-family:Inter,"Segoe UI",Arial,sans-serif;color:#20262e;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
                .head{display:flex;justify-content:space-between;align-items:end;border-bottom:2px solid #9b6a12;padding-bottom:3mm;margin-bottom:4mm}.eyebrow{font-size:8pt;text-transform:uppercase;letter-spacing:.1em;color:#9b6a12;font-weight:800}h1{margin:1mm 0 0;font-size:20pt;letter-spacing:-.03em}.meta{font-size:8pt;color:#667085;text-align:right}
                table{width:100%;border-collapse:collapse;table-layout:fixed}th{background:#252b33;color:white;font-size:7.5pt;text-transform:uppercase;letter-spacing:.035em;text-align:left;padding:2mm}td{font-size:8pt;line-height:1.25;padding:1.8mm 2mm;border-bottom:1px solid #e5e7eb;vertical-align:top;overflow-wrap:anywhere}tbody tr:nth-child(even){background:#f8fafc}.center{text-align:center;font-size:11pt}.foot{margin-top:4mm;font-size:7.5pt;color:#7a8490;border-top:1px solid #e5e7eb;padding-top:2mm}
            </style></head><body><div class="head"><div><div class="eyebrow">Sternsinger Verwaltung · Personenliste</div><h1>${escapeHtml(title)}</h1></div><div class="meta">${rows.length} Einträge<br>${new Date().toLocaleDateString('de-DE')}</div></div><table><thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${rowHtml}</tbody></table><div class="foot">${escapeHtml(title)} · ${rows.length} Einträge</div></body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 100);
}

function printAllData() {
  if (people.length === 0) {
    showToast('Noch keine Personen!', '#e74c3c');
    return;
  }
  const w = window.open();
  // aktuelle Sortierung aus Personen-Tab übernehmen. [web:149]
  const sorted = getSortedTableData(people);

  w.document.write(`<html><head><title>Alle Personen</title><style>
                body{font-family:Arial;margin:20px}
                table{width:100%;border-collapse:collapse;margin:20px 0}
                th,td{border:1px solid #333;padding:8px;text-align:left}
                th{background:#333;color:white}
            </style></head><body><h1>Alle Personen</h1><table><thead><tr><th>Status</th><th>Vorname</th><th>Nachname</th><th>Rollen</th><th>Adresse</th><th>Tel</th><th>Info</th><th>Einverständnis</th>
</tr></thead><tbody>`);
  sorted.forEach((p) => {
    const s = p.groupId
      ? `✓ ${groups.find((g) => g.id === p.groupId)?.name}`
      : hasAnyGroupRole(p)
        ? '⚠ Nicht zugewiesen'
        : hasRole(p, 'helfer')
          ? 'Helfer / ohne Gruppe'
          : '—';
    w.document
      .write(`<tr><td>${s}</td><td>${p.vorname}</td><td>${p.nachname}</td><td>${exportRoleLabel(p)}</td><td>${p.adresse || '-'}</td><td>${p.tel || '-'}</td><td>${p.info || '-'}</td><td>
  ${hasRole(p, 'sternsinger') ? (p.einverstaendnis ? '✓' : '✗') : '-'}
</td>

</tr>`);
  });
  w.document.write(`</tbody></table></body></html>`);
  w.document.close();
  w.print();
}

let serverSaveChain = Promise.resolve();

function setServerStatus(text, isError = false) {
  const el = document.getElementById('serverSaveStatus');
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('error', isError);
}

function saveToStorage() {
  updateClothingSchedule();
  setServerStatus('Speichert …');
  const snapshot = JSON.parse(
    JSON.stringify({
      people,
      groups,
      settings: appSettings,
      savedDate: new Date().toISOString(),
    }),
  );

  serverSaveChain = serverSaveChain
    .catch(() => {})
    .then(async () => {
      const response = await fetch('/api/state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(snapshot),
      });
      if (response.status === 401) {
        window.location.href = '/login';
        return;
      }
      if (!response.ok) {
        const detail = await response.json().catch(() => ({}));
        if (response.status === 423) {
          donationEditUnlocked = false;
          setTimeout(() => loadFromStorage().then(() => renderDonations()), 0);
        }
        throw new Error(detail.error || 'Speichern fehlgeschlagen');
      }
      setServerStatus('Gespeichert');
    })
    .catch((err) => {
      console.error(err);
      setServerStatus('Server: Speicherfehler – bitte prüfen', true);
      showToast(err.message || 'Fehler beim Speichern auf dem Server!', '#e74c3c');
      if (document.getElementById('donations-tab')?.classList.contains('active')) renderDonations();
    });
  return serverSaveChain;
}

async function loadFromStorage() {
  setServerStatus('Lädt …');
  try {
    const response = await fetch('/api/state', { cache: 'no-store' });
    if (response.status === 401) {
      window.location.href = '/login';
      return;
    }
    if (!response.ok) throw new Error('Laden fehlgeschlagen');
    const data = await response.json();
    people = Array.isArray(data.people) ? data.people : [];
    groups = Array.isArray(data.groups) ? data.groups : [];
    appSettings = data.settings && typeof data.settings === 'object' ? data.settings : {};
    donationEditUnlocked = !!data.donationUnlocked;
    ensureAppSettings();
    normalizeMeetingPoints();
    normalizePersonRoles();
    groups.forEach((g) => {
      ensureGroupCellsStructure(g);
      ensureGroupExtraFields(g);
    });
    updateClothingSchedule();
    normalizeGroupRoleAssignments();
    ensureHelperTasks();
    normalizeSternsingerFields();
    setServerStatus('Verbunden');
  } catch (err) {
    console.error(err);
    people = [];
    groups = [];
    setServerStatus('Server: Verbindung fehlgeschlagen', true);
    showToast('Serverdaten konnten nicht geladen werden!', '#e74c3c');
  }
  renderGroups();
  updateDataList();
  renderSettings();
}

function exportData() {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          { people, groups, settings: appSettings, exportDate: new Date().toISOString() },
          null,
          2,
        ),
      ],
      { type: 'application/json' },
    ),
  );
  link.download = `sternsinger_${new Date().toISOString().split('T')[0]}.json`;
  link.click();
  showToast('Daten exportiert!');
}

async function importData() {
  const ok = await askConfirm(
    'Daten sicher importieren?',
    'Der importierte aktive Datenbestand wird übernommen. Bestehende Archive, Spenden- und Datenschutzdaten bleiben erhalten. Vor dem Import wird automatisch eine „Sicherung vor Import“ des aktuellen Standes angelegt.',
    'Datei auswählen',
  );
  if (!ok) return;
  document.getElementById('fileInput').click();
}

function handleFileImport(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    try {
      const data = JSON.parse(ev.target.result);
      if (!data || typeof data !== 'object' || Array.isArray(data))
        throw new Error('Die Importdatei enthält keinen gültigen Datenbestand.');
      const response = await fetch('/api/import-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Import fehlgeschlagen.');
      await loadFromStorage();
      updateDataList();
      renderGroups();
      renderSettings();
      renderAllPersonTabs();
      renderArchive();
      updateNavCounts();
      const preserved = Number(result.preservedArchives || 0);
      showToast(
        `Import abgeschlossen. ${preserved} bestehende Archive erhalten; Sicherung vor Import erstellt.`,
      );
    } catch (err) {
      showToast(err.message || 'Fehler beim Import!', '#e74c3c');
    } finally {
      e.target.value = '';
    }
  };
  reader.onerror = () => {
    showToast('Importdatei konnte nicht gelesen werden.', '#e74c3c');
    e.target.value = '';
  };
  reader.readAsText(file);
}

let confirmResolver = null;
function askConfirm(title, text, confirmLabel = 'Bestätigen') {
  const modal = document.getElementById('confirmModal');
  const titleEl = document.getElementById('confirmTitle');
  const textEl = document.getElementById('confirmText');
  const yes = document.getElementById('confirmYes');
  const no = document.getElementById('confirmNo');
  if (confirmResolver) {
    confirmResolver(false);
    confirmResolver = null;
  }
  titleEl.textContent = title;
  textEl.textContent = text;
  yes.textContent = confirmLabel;
  yes.classList.toggle('destructive', /(lösch|entfern|zurücksetz|abschließ|überschreib)/i.test(confirmLabel));
  modal.classList.add('active');
  return new Promise((resolve) => {
    confirmResolver = resolve;
    const finish = (value) => {
      modal.classList.remove('active');
      yes.onclick = null;
      no.onclick = null;
      modal.onclick = null;
      document.removeEventListener('keydown', onKey);
      if (confirmResolver) {
        const r = confirmResolver;
        confirmResolver = null;
        r(value);
      }
    };
    const onKey = (ev) => {
      if (ev.key === 'Escape') finish(false);
    };
    yes.onclick = () => finish(true);
    no.onclick = () => finish(false);
    modal.onclick = (ev) => {
      if (ev.target === modal) finish(false);
    };
    document.addEventListener('keydown', onKey);
    setTimeout(
      () => (/(lösch|entfern|zurücksetz|abschließ|überschreib)/i.test(confirmLabel) ? no : yes).focus(),
      0,
    );
  });
}

function foodLabel(value) {
  return value === 'vegan' ? 'Vegan' : value === 'vegetarisch' ? 'Vegetarisch' : '';
}

function foodSummaryPlain(person) {
  if (!person || !hasRole(person, 'sternsinger')) return '';
  const parts = [];
  const diet = foodLabel(person.ernaehrung);
  if (diet) parts.push(diet);
  const intolerances = (person.unvertraeglichkeiten || '').trim();
  if (intolerances) parts.push(`Unverträglichkeiten/Allergien: ${intolerances}`);
  return parts.join(' · ');
}

function foodSummaryHtml(person, withPrefix = false) {
  const plain = foodSummaryPlain(person);
  if (!plain) return '';
  const content = escapeHtml(plain);
  return withPrefix
    ? `<br><small><strong>Essen:</strong> ${content}</small>`
    : `<span class="diet-note">${content}</span>`;
}

function normalizeSternsingerFields() {
  people
    .filter((p) => hasRole(p, 'sternsinger'))
    .forEach((p) => {
      if (p.einverstaendnis == null) p.einverstaendnis = false;
      p.fotoEinverstaendnis = p.fotoEinverstaendnis === true || p.fotoEinverstaendnis === 1;
      if (p.infoNaechsteAktion == null) p.infoNaechsteAktion = false;
      if (!p.ernaehrung) p.ernaehrung = 'normal';
      if (p.unvertraeglichkeiten == null) p.unvertraeglichkeiten = '';
      if (p.sternsingerNotiz == null) p.sternsingerNotiz = '';
    });
}

function renderMealRequirements() {
  const el = document.getElementById('mealRequirements');
  if (!el) return;
  const cards = groups
    .map((g) => {
      ensureGroupCellsStructure(g);
      const kidIds = [
        'Sternträger',
        'Sternhüter',
        'Kaspar (Weißer)',
        'Melchior (Brauner)',
        'Balthasar (Schwarzer)',
      ].flatMap((row) => g.cells[row] || []);
      const kids = kidIds
        .map((id) => people.find((p) => p.id === id && hasRole(p, 'sternsinger')))
        .filter(Boolean);
      const noteworthy = kids.filter((p) => !!foodSummaryPlain(p));
      if (!noteworthy.length) return '';
      const items = noteworthy
        .map(
          (p) =>
            `<li><strong>${escapeHtml(p.vorname)} ${escapeHtml(p.nachname)}</strong>: ${escapeHtml(foodSummaryPlain(p))}</li>`,
        )
        .join('');
      return `<div class="food-group-card"><h4>${escapeHtml(g.name)}</h4><ul>${items}</ul></div>`;
    })
    .filter(Boolean);
  el.innerHTML = cards.length
    ? `<div class="food-summary-grid">${cards.join('')}</div>`
    : '<div class="schedule-empty">Keine besonderen Essenshinweise eingetragen.</div>';
}

function renderActionStatus() {
  ensureAppSettings();
  const el = document.getElementById('actionStatusCard');
  if (!el) return;
  const a = appSettings.action || {};
  const date = a.date ? formatDateDE(a.date) : '06.01.' + (a.year || getNextSternsingerYear());
  el.innerHTML = `<strong>${escapeHtml(a.label || `Sternsinger ${a.year || ''}`)}</strong><div class="action-status-meta">Aktionstag: ${escapeHtml(date)} · ${people.length} Personen · ${groups.length} Gruppen</div>`;
}

function openActionRolloverModal() {
  ensureAppSettings();
  const currentYear =
    parseInt(appSettings.action?.year || String(appSettings.gdDatum || '').slice(0, 4), 10) ||
    getNextSternsingerYear();
  const nextYear = currentYear + 1;
  document.getElementById('rolloverArchiveLabel').value =
    `${appSettings.action?.label || `Sternsinger ${currentYear}`} – abgeschlossen`;
  document.getElementById('rolloverNextDate').value = `${nextYear}-01-06`;
  document.getElementById('actionRolloverModal').classList.add('active');
}

function closeActionRolloverModal() {
  document.getElementById('actionRolloverModal')?.classList.remove('active');
}

async function submitActionRollover() {
  const nextDate = document.getElementById('rolloverNextDate')?.value || '';
  if (!/^\d{4}-01-06$/.test(nextDate)) {
    showToast('Die neue Aktion muss am 6. Januar liegen.', '#e74c3c');
    return;
  }
  const categories = [];
  if (document.getElementById('rolloverSternsinger')?.checked) categories.push('sternsinger');
  if (document.getElementById('rolloverBegleiter')?.checked) categories.push('begleiter');
  if (document.getElementById('rolloverMittagessen')?.checked) categories.push('mittagessen');
  if (document.getElementById('rolloverHelfer')?.checked) categories.push('helfer');
  const ok = await askConfirm(
    'Aktion wirklich abschließen?',
    'Der aktuelle Stand wird archiviert und danach durch die neue Jahresaktion ersetzt. Dieser Schritt ist bewusst größer als eine normale Speicherung.',
    'Abschließen & neue starten',
  );
  if (!ok) return;
  try {
    const response = await fetch('/api/action/rollover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        archiveLabel: (document.getElementById('rolloverArchiveLabel')?.value || '').trim(),
        nextDate,
        transferCategories: categories,
        keepGroupStructure: document.getElementById('rolloverGroupStructure')?.checked !== false,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Jahreswechsel fehlgeschlagen.');
    closeActionRolloverModal();
    await loadFromStorage();
    renderSettings();
    renderGroups();
    renderAllPersonTabs();
    renderStreetAssignments();
    updateDataList();
    updateNavCounts();
    showToast(`Neue Aktion ${nextDate.slice(0, 4)} gestartet.`);
  } catch (err) {
    showToast(err.message || 'Jahreswechsel fehlgeschlagen.', '#e74c3c');
  }
}

function openGroupRouteMap(groupId) {
  const group = groups.find((g) => g.id === groupId);
  if (!group) return;
  ensureGroupStreetAssignments(group);
  if (!group.streetAssignments.length) {
    showToast('Dieser Gruppe sind noch keine Straßen zugeordnet.', '#e67e22');
    return;
  }
  window.open(`/gruppenkarte?group=${encodeURIComponent(groupId)}`, '_blank', 'noopener');
}

function createArchive() {
  ensureAppSettings();
  const labelInput = document.getElementById('archiveLabel');
  const year = getNextSternsingerYear();
  const label = (labelInput?.value || '').trim() || `Sternsinger ${year}`;
  const settingsSnapshot = JSON.parse(JSON.stringify(appSettings));
  delete settingsSnapshot.archives;
  appSettings.archives.unshift({
    id: makeId('archive'),
    label,
    createdAt: new Date().toISOString(),
    people: JSON.parse(JSON.stringify(people)),
    groups: JSON.parse(JSON.stringify(groups)),
    settings: settingsSnapshot,
  });
  if (labelInput) labelInput.value = '';
  saveToStorage();
  renderArchive();
  updateNavCounts();
  showToast('Planungsstand archiviert!');
}

function renderArchive() {
  ensureAppSettings();
  const el = document.getElementById('archiveList');
  if (!el) return;
  const archives = appSettings.archives || [];
  if (!archives.length) {
    el.innerHTML = '<div class="archive-empty">Noch keine archivierten Planungsstände vorhanden.</div>';
    return;
  }
  el.innerHTML = archives
    .map(
      (a) =>
        `<div class="archive-card"><div class="archive-head"><div><strong>${escapeHtml(a.label || 'Archiv')}</strong><div class="archive-meta">${a.archiveType === 'action' ? 'Abgeschlossene Jahresaktion · ' : ''}Gespeichert: ${a.createdAt ? new Date(a.createdAt).toLocaleString('de-DE') : '-'} · ${(a.people || []).length} Personen · ${(a.groups || []).length} Gruppen · ${(a.settings?.streets || []).length} Straßen · ${(a.settings?.houseRegistrations || []).length} Hausanmeldungen</div></div><div class="archive-actions"><button type="button" class="btn btn-small" onclick="downloadArchive('${a.id}')">${svg('download')} JSON</button><button type="button" class="btn btn-secondary btn-small btn-compact" onclick="restoreArchive('${a.id}')">${svg('refresh-cw')} Wiederherstellen</button><button type="button" class="btn btn-danger btn-small btn-compact" onclick="deleteArchive('${a.id}')">${svg('trash-2')} Löschen</button></div></div></div>`,
    )
    .join('');
}

function downloadArchive(id) {
  const a = (appSettings.archives || []).find((x) => x.id === id);
  if (!a) return;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          {
            people: a.people || [],
            groups: a.groups || [],
            settings: a.settings || {},
            archiveLabel: a.label,
            exportDate: new Date().toISOString(),
          },
          null,
          2,
        ),
      ],
      { type: 'application/json' },
    ),
  );
  link.download = `${(a.label || 'sternsinger-archiv').replace(/[^a-z0-9_-]+/gi, '_')}.json`;
  link.click();
}

async function restoreArchive(id) {
  const a = (appSettings.archives || []).find((x) => x.id === id);
  if (!a) return;
  const ok = await askConfirm(
    'Archiv wiederherstellen?',
    `Der aktuelle Planungsstand wird durch „${a.label}“ ersetzt. Vorher am besten den aktuellen Stand archivieren.`,
    'Wiederherstellen',
  );
  if (!ok) return;
  const archives = appSettings.archives;
  const previousHelperCatalog = getHelperTaskCatalog();
  people = JSON.parse(JSON.stringify(a.people || []));
  groups = JSON.parse(JSON.stringify(a.groups || []));
  appSettings = JSON.parse(JSON.stringify(a.settings || {}));
  appSettings.archives = archives;
  if (!Array.isArray(appSettings.helperTaskCatalog)) appSettings.helperTaskCatalog = previousHelperCatalog;
  ensureAppSettings();
  normalizeMeetingPoints();
  normalizePersonRoles();
  groups.forEach((g) => {
    ensureGroupCellsStructure(g);
    ensureGroupExtraFields(g);
  });
  normalizeGroupRoleAssignments();
  ensureHelperTasks();
  normalizeSternsingerFields();
  saveToStorage();
  updateDataList();
  renderGroups();
  renderSettings();
  renderAllPersonTabs();
  renderStreetAssignments();
  showToast('Archiv wiederhergestellt!');
}

async function deleteArchive(id) {
  const a = (appSettings.archives || []).find((x) => x.id === id);
  if (!a) return;
  const ok = await askConfirm('Archiv löschen?', `Archiv „${a.label}“ dauerhaft löschen?`, 'Löschen');
  if (!ok) return;
  appSettings.archives = appSettings.archives.filter((x) => x.id !== id);
  saveToStorage();
  renderArchive();
  updateNavCounts();
  showToast('Archiv gelöscht!');
}

function showToast(msg, color = '#27ae60') {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = msg;
  toast.classList.toggle('error', ['#e74c3c', '#e67e22'].includes(color));
  toast.setAttribute('role', 'status');
  document.querySelector('.toast')?.remove();
  document.body.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 3000);
}

function validGroupSlotPerson(g, row) {
  ensureGroupCellsStructure(g);
  const requiredRole = assignmentCategoryForRow(row);
  return (
    (g.cells[row] || [])
      .map((id) => people.find((p) => p.id === id))
      .find((p) => p && hasRole(p, requiredRole)) || null
  );
}

function isGroupComplete(g) {
  return [
    'Sternträger',
    'Kaspar (Weißer)',
    'Melchior (Brauner)',
    'Balthasar (Schwarzer)',
    'Begleiter',
    'Mittagessen',
  ].every((row) => !!validGroupSlotPerson(g, row));
}

function countGroupPersons(g) {
  ensureGroupCellsStructure(g);
  return ROWS.reduce((count, row) => count + (validGroupSlotPerson(g, row) ? 1 : 0), 0);
}

function toggleAllGroups(btn) {
  const shouldCollapse = groups.some((g) => !collapsedGroups[g.id]);
  groups.forEach((g) => {
    collapsedGroups[g.id] = shouldCollapse;
  });
  renderGroups();
  btn = document.querySelector('#groups-tab .filter-section .collapse-btn');
  if (btn) btn.textContent = shouldCollapse ? 'Alle ausklappen' : 'Alle einklappen';
}

function toggleGroupCollapse(gId) {
  collapsedGroups[gId] = !collapsedGroups[gId];
  const c = document.querySelector(`[data-group-content="${gId}"]`);
  const btn = document.querySelector(`[data-collapse-button="${gId}"]`);
  if (c) c.classList.toggle('collapsed', collapsedGroups[gId]);
  if (btn) btn.setAttribute('aria-expanded', String(!collapsedGroups[gId]));
  updateCollapseLabel();
}

function renameGroup(gId) {
  renamingGroupId = gId;
  const g = groups.find((x) => x.id === gId);
  document.getElementById('renameInput').value = g.name;
  document.getElementById('renameModal').classList.add('active');
}

function saveGroupName() {
  const name = document.getElementById('renameInput').value.trim();
  if (!name) {
    showToast('Bitte Namen eingeben!', '#e74c3c');
    return;
  }
  const g = groups.find((x) => x.id === renamingGroupId);
  if (g) {
    g.name = name;
    saveToStorage();
    renderGroups();
    renderStreetAssignments();
    showToast('Gruppe umbenannt!');
  }
  closeRenameModal();
}

function closeRenameModal() {
  document.getElementById('renameModal').classList.remove('active');
  renamingGroupId = null;
}

// CSV als "gedrehte" Tabelle (Zeilen = Felder, Spalten = Personen) mit aktueller Sortierung. [web:138][web:150]
function exportPersonsCSV() {
  if (people.length === 0) {
    showToast('Keine Personen!', '#e74c3c');
    return;
  }
  const sorted = getSortedTableData(people);
  const headers = [
    'Status',
    'Vorname',
    'Nachname',
    'Rollen',
    'Adresse',
    'Telefon',
    'Info',
    'Ernährung',
    'Unverträglichkeiten',
    'Sternsinger-Notiz',
    'Einverständnis',
    'Erklärung vorhanden',
    'Foto-Freigabe',
    'Nächstes Mal informieren',
  ];
  const rows = sorted.map((p) => {
    const status = p.groupId
      ? `Gruppe: ${groups.find((g) => g.id === p.groupId)?.name || ''}`
      : hasAnyGroupRole(p)
        ? 'Nicht zugewiesen'
        : hasRole(p, 'helfer')
          ? 'Helfer / ohne Gruppe'
          : '';
    return [
      status,
      p.vorname,
      p.nachname,
      exportRoleLabel(p),
      p.adresse || '',
      p.tel || '',
      p.info || '',
      hasRole(p, 'sternsinger') ? foodLabel(p.ernaehrung) : '',
      hasRole(p, 'sternsinger') ? p.unvertraeglichkeiten || '' : '',
      hasRole(p, 'sternsinger') ? p.sternsingerNotiz || '' : '',
      hasRole(p, 'sternsinger') ? (p.einverstaendnis ? 'Ja' : 'Nein') : '',
      hasRole(p, 'sternsinger') ? (p.einverstaendnisDatei?.id ? 'Ja' : 'Nein') : '',
      hasRole(p, 'sternsinger') ? (p.fotoEinverstaendnis ? 'Ja' : 'Nein') : '',
      hasRole(p, 'sternsinger') ? (p.infoNaechsteAktion ? 'Ja' : 'Nein') : '',
    ];
  });
  const csv = [headers, ...rows]
    .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';'))
    .join('\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  link.download = `sternsinger_${new Date().toISOString().split('T')[0]}.csv`;
  link.click();
  showToast('CSV exportiert!');
}

document.getElementById('fileInput').addEventListener('change', handleFileImport);

function consentDocumentCell(p) {
  const doc = p.einverstaendnisDatei;
  if (doc?.id) {
    return `<div class="consent-file">
      <a class="consent-upload-btn" href="/api/uploads/${encodeURIComponent(doc.id)}" target="_blank" rel="noopener" aria-label="Erklärung ansehen" title="Erklärung ansehen"><span class="consent-action-icon">${svg('file-text')}</span><span class="consent-action-label">Ansehen</span></a>
      <label class="consent-upload-btn" aria-label="Erklärung ersetzen" title="Erklärung ersetzen"><span class="consent-action-icon">${svg('refresh-cw')}</span><span class="consent-action-label">Ersetzen</span><input class="consent-upload-input" type="file" accept=".pdf,.png,.jpg,.jpeg" onchange="uploadConsent('${p.id}', this)"></label>
      <button type="button" class="consent-upload-btn danger" onclick="removeConsentDocument('${p.id}')" aria-label="Erklärung löschen" title="Erklärung löschen"><span class="consent-action-icon">${svg('trash-2')}</span><span class="consent-action-label">Löschen</span></button>
    </div>`;
  }
  return `<div class="consent-file">
    <label class="consent-upload-btn primary" aria-label="Erklärung hochladen" title="Erklärung hochladen"><span class="consent-action-icon">${svg('paperclip')}</span><span class="consent-action-label">Hochladen</span><input class="consent-upload-input" type="file" accept=".pdf,.png,.jpg,.jpeg" onchange="uploadConsent('${p.id}', this)"></label>
  </div>`;
}

function escapeHtml(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[c],
  );
}

function isUploadReferencedByArchive(uploadId) {
  if (!uploadId) return false;
  ensureAppSettings();
  return (appSettings.archives || []).some((a) =>
    (a.people || []).some((p) => p.einverstaendnisDatei?.id === uploadId),
  );
}

function deleteUnusedConsentUpload(uploadId) {
  if (!uploadId || isUploadReferencedByArchive(uploadId)) return;
  return fetch(`/api/uploads/${encodeURIComponent(uploadId)}`, { method: 'DELETE' }).catch(() => {});
}

async function uploadConsent(personId, input) {
  const file = input.files?.[0];
  if (!file) return;
  const p = people.find((x) => x.id === personId && hasRole(x, 'sternsinger'));
  if (!p) return;
  const oldId = p.einverstaendnisDatei?.id;
  const form = new FormData();
  form.append('file', file);
  try {
    setServerStatus('Server: Erklärung wird hochgeladen…');
    const response = await fetch(`/api/consent/${encodeURIComponent(personId)}`, {
      method: 'POST',
      body: form,
    });
    if (response.status === 401) {
      window.location.href = '/login';
      return;
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Upload fehlgeschlagen');
    p.einverstaendnisDatei = data;
    p.einverstaendnis = true;
    saveToStorage().then(() => deleteUnusedConsentUpload(oldId));
    updateAllDataTable();
    renderPersonCategory('sternsinger');
    showToast('Einverständniserklärung hochgeladen!');
  } catch (err) {
    console.error(err);
    setServerStatus('Server: Uploadfehler', true);
    showToast(err.message || 'Upload fehlgeschlagen!', '#e74c3c');
  } finally {
    input.value = '';
  }
}

async function removeConsentDocument(personId) {
  const p = people.find((x) => x.id === personId);
  const uploadId = p?.einverstaendnisDatei?.id;
  if (!p || !uploadId) return;
  const ok = await askConfirm(
    'Erklärung löschen?',
    `Die hochgeladene Einverständniserklärung von ${p.vorname} ${p.nachname} wirklich löschen?`,
    'Löschen',
  );
  if (!ok) return;
  p.einverstaendnisDatei = null;
  saveToStorage().then(() => deleteUnusedConsentUpload(uploadId));
  updateAllDataTable();
  renderPersonCategory('sternsinger');
  showToast('Erklärung gelöscht!');
}

function applyDesktopNavState(collapsed) {
  document.body.classList.toggle('nav-collapsed', !!collapsed);
  localStorage.setItem('sternsinger_nav_collapsed', collapsed ? '1' : '0');
  const b = document.getElementById('navCollapseToggle');
  if (b) {
    b.setAttribute('aria-label', collapsed ? 'Navigation ausklappen' : 'Navigation einklappen');
    b.title = collapsed ? 'Navigation ausklappen' : 'Navigation einklappen';
  }
}
function toggleDesktopNav() {
  applyDesktopNavState(!document.body.classList.contains('nav-collapsed'));
}
function initDesktopNav() {
  applyDesktopNavState(localStorage.getItem('sternsinger_nav_collapsed') === '1');
}

function renderPrivacySettings() {
  ensureAppSettings();
  const p = appSettings.privacy || {};
  const set = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val ?? '';
  };
  set('privacyControllerName', p.controllerName || '');
  set('privacyControllerContact', p.controllerContact || '');
  set('privacyRetentionYears', String(p.retentionYears || 3));
  set('privacyAuditRetentionDays', String(p.auditRetentionDays || 180));
  const map = document.getElementById('privacyExternalMapsEnabled');
  if (map) map.checked = p.externalMapsEnabled !== false;
  const sel = document.getElementById('privacyPersonSelect');
  if (sel) {
    const sorted = [...people].sort((a, b) =>
      `${a.nachname} ${a.vorname}`.localeCompare(`${b.nachname} ${b.vorname}`, 'de'),
    );
    sel.innerHTML = sorted.length
      ? sorted
          .map(
            (x) =>
              `<option value="${escapeHtml(x.id)}">${escapeHtml(x.nachname)}, ${escapeHtml(x.vorname)} · ${escapeHtml(getPersonRoleLabel(x))}</option>`,
          )
          .join('')
      : '<option value="">Keine Personen vorhanden</option>';
  }
  const erase = document.getElementById('privacyEraseButton');
  if (erase) erase.hidden = CURRENT_ROLE !== 'superadmin';
  const audit = document.getElementById('privacyAuditSection');
  if (audit) audit.hidden = CURRENT_ROLE !== 'superadmin';
  const configIds = [
    'privacyControllerName',
    'privacyControllerContact',
    'privacyRetentionYears',
    'privacyAuditRetentionDays',
    'privacyExternalMapsEnabled',
  ];
  configIds.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.disabled = CURRENT_ROLE !== 'superadmin';
  });
  const saveBtn = document.getElementById('privacySaveButton');
  if (saveBtn) saveBtn.hidden = CURRENT_ROLE !== 'superadmin';
  const purgeBtn = document.getElementById('privacyPurgeArchiveButton');
  if (purgeBtn) purgeBtn.hidden = CURRENT_ROLE !== 'superadmin';
  if (CURRENT_ROLE === 'superadmin') loadPrivacyAudit();
}
function savePrivacySettings() {
  ensureAppSettings();
  appSettings.privacy.controllerName = document.getElementById('privacyControllerName')?.value.trim() || '';
  appSettings.privacy.controllerContact =
    document.getElementById('privacyControllerContact')?.value.trim() || '';
  appSettings.privacy.retentionYears =
    parseInt(document.getElementById('privacyRetentionYears')?.value || '3', 10) || 3;
  appSettings.privacy.auditRetentionDays =
    parseInt(document.getElementById('privacyAuditRetentionDays')?.value || '180', 10) || 180;
  appSettings.privacy.externalMapsEnabled =
    document.getElementById('privacyExternalMapsEnabled')?.checked !== false;
  saveToStorage();
  showToast('Datenschutz-Einstellungen gespeichert.');
}
async function exportPrivacyPerson() {
  const id = document.getElementById('privacyPersonSelect')?.value;
  if (!id) {
    showToast('Bitte eine Person auswählen.', '#e74c3c');
    return;
  }
  try {
    const r = await fetch('/api/privacy/person/' + encodeURIComponent(id), { cache: 'no-store' });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'Datenauskunft konnte nicht erstellt werden.');
    const p = d.person || {};
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }));
    a.download = `Datenauskunft-${(p.nachname || 'Person').replace(/[^a-z0-9äöüß_-]/gi, '_')}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('Datenauskunft erstellt.');
  } catch (err) {
    showToast(err.message || 'Datenauskunft fehlgeschlagen.', '#e74c3c');
  }
}
async function erasePrivacyPerson() {
  const id = document.getElementById('privacyPersonSelect')?.value;
  const p = people.find((x) => x.id === id);
  if (!p) return;
  const ok = await askConfirm(
    'Personendaten vollständig löschen?',
    `${p.vorname} ${p.nachname} wird aus der aktuellen Aktion, allen Gruppen und allen Jahresarchiven entfernt. Dieser Vorgang ist nicht rückgängig zu machen.`,
    'Endgültig löschen',
  );
  if (!ok) return;
  try {
    const r = await fetch('/api/privacy/person/' + encodeURIComponent(id), { method: 'DELETE' });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Löschen fehlgeschlagen.');
    await loadFromStorage();
    renderPrivacySettings();
    showToast('Personendaten vollständig gelöscht.');
  } catch (err) {
    showToast(err.message || 'Löschen fehlgeschlagen.', '#e74c3c');
  }
}

async function purgeExpiredArchives() {
  if (CURRENT_ROLE !== 'superadmin') return;
  ensureAppSettings();
  const years = parseInt(appSettings.privacy?.retentionYears || 3, 10) || 3;
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - years);
  const archives = Array.isArray(appSettings.archives) ? appSettings.archives : [];
  const expired = archives.filter((a) => {
    const d = new Date(a.createdAt || 0);
    return !Number.isNaN(d.getTime()) && d < cutoff;
  });
  if (!expired.length) {
    showToast(`Keine Archive älter als ${years} Jahr${years === 1 ? '' : 'e'} gefunden.`);
    return;
  }
  const ok = await askConfirm(
    'Aufbewahrungsfrist anwenden?',
    `${expired.length} Archiv${expired.length === 1 ? '' : 'e'} älter als ${years} Jahr${years === 1 ? '' : 'e'} werden dauerhaft gelöscht.`,
    'Archive löschen',
  );
  if (!ok) return;
  const expiredIds = new Set(expired.map((a) => a.id));
  const candidateUploads = new Set();
  expired.forEach((a) =>
    (a.people || []).forEach((p) => {
      const id = p.einverstaendnisDatei?.id;
      if (id) candidateUploads.add(id);
    }),
  );
  appSettings.archives = archives.filter((a) => !expiredIds.has(a.id));
  await saveToStorage();
  candidateUploads.forEach((id) => {
    if (!isUploadReferencedByArchive(id) && !people.some((p) => p.einverstaendnisDatei?.id === id))
      fetch('/api/uploads/' + encodeURIComponent(id), { method: 'DELETE' }).catch(() => {});
  });
  renderArchive();
  showToast(
    `${expired.length} alte${expired.length === 1 ? 's' : ''} Archiv${expired.length === 1 ? '' : 'e'} gelöscht.`,
  );
}

function auditActionLabel(action) {
  const m = {
    login_success: 'Anmeldung',
    login_failed: 'Fehlgeschlagene Anmeldung',
    password_changed: 'Passwort geändert',
    account_email_changed: 'Reset-E-Mail geändert',
    person_data_exported: 'Datenauskunft',
    person_data_erased: 'Person vollständig gelöscht',
    donations_finalized: 'Spenden abgeschlossen',
    donations_reset: 'Spenden zurückgesetzt',
    action_rollover: 'Jahresaktion abgeschlossen',
    audit_log_purged: 'Audit bereinigt',
    missing_consent_exported: 'Fehlende Einverständniserklärungen exportiert',
    full_backup_downloaded: 'Vollständiges Backup erstellt',
  };
  return m[action] || action.replaceAll('_', ' ');
}
async function loadPrivacyAudit() {
  const el = document.getElementById('privacyAuditList');
  if (!el || CURRENT_ROLE !== 'superadmin') return;
  try {
    const r = await fetch('/api/privacy/audit?limit=150', { cache: 'no-store' });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'Audit konnte nicht geladen werden.');
    el.innerHTML = (d.entries || []).length
      ? (d.entries || [])
          .map(
            (e) =>
              `<div class="audit-row"><time>${escapeHtml(new Date(String(e.created_at).replace(' ', 'T') + 'Z').toLocaleString('de-DE'))}</time><div class="audit-user">${escapeHtml(e.username || 'System')} · ${escapeHtml(e.role || '')}</div><div><strong>${escapeHtml(auditActionLabel(e.action || ''))}</strong></div></div>`,
          )
          .join('')
      : '<div class="settings-help">Noch keine Einträge.</div>';
  } catch (err) {
    el.innerHTML = `<div class="warning-box">${escapeHtml(err.message || 'Audit konnte nicht geladen werden.')}</div>`;
  }
}
async function purgePrivacyAudit() {
  if (CURRENT_ROLE !== 'superadmin') return;
  const days = parseInt(document.getElementById('privacyAuditRetentionDays')?.value || '180', 10) || 180;
  const ok = await askConfirm(
    'Audit-Protokoll bereinigen?',
    `Einträge, die älter als ${days} Tage sind, werden dauerhaft gelöscht.`,
    'Bereinigen',
  );
  if (!ok) return;
  try {
    const r = await fetch('/api/privacy/purge-audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ days }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'Bereinigung fehlgeschlagen.');
    showToast(`${d.deleted || 0} alte Audit-Einträge gelöscht.`);
    loadPrivacyAudit();
  } catch (err) {
    showToast(err.message || 'Bereinigung fehlgeschlagen.', '#e74c3c');
  }
}

function toggleConsent(id, val) {
  const p = people.find((x) => x.id === id);
  if (!p || !hasRole(p, 'sternsinger')) return;
  p.einverstaendnis = val;
  p.einverstaendnisAt = val ? new Date().toISOString() : null;
  saveToStorage();
  renderPersonCategory('sternsinger');
  renderGroups();
}

document.addEventListener('click', (event) => {
  const panel = document.getElementById('navMenuPanel');
  const trigger = document.getElementById('navMenuTrigger');
  if (panel?.classList.contains('open') && !panel.contains(event.target) && !trigger?.contains(event.target))
    closeNavMenu();
});

function toggleNextActionInfo(id, val) {
  const p = people.find((x) => x.id === id);
  if (!p || !hasRole(p, 'sternsinger')) return;
  p.infoNaechsteAktion = !!val;
  p.infoNaechsteAktionAt = val ? new Date().toISOString() : null;
  saveToStorage();
  renderPersonCategory('sternsinger');
}

function togglePhotoConsent(id, val) {
  const p = people.find((x) => x.id === id);
  if (!p || !hasRole(p, 'sternsinger')) return;
  p.fotoEinverstaendnis = val;
  p.fotoEinverstaendnisAt = val ? new Date().toISOString() : null;
  saveToStorage();
  renderPersonCategory('sternsinger');
  renderGroups();
}

async function confirmPhotoConsent(id, checkbox) {
  const p = people.find((x) => x.id === id && hasRole(x, 'sternsinger'));
  if (!p) return;
  const desired = !!checkbox.checked;
  const action = desired ? 'Foto-Einwilligung setzen?' : 'Foto-Einwilligung entfernen?';
  const text = desired
    ? `Bestätigen, dass für ${p.vorname} ${p.nachname} eine Foto-Einwilligung vorliegt?`
    : `Bestätigen, dass die Foto-Einwilligung für ${p.vorname} ${p.nachname} nicht mehr als vorhanden markiert werden soll?`;
  const ok = await askConfirm(action, text, desired ? 'Einwilligung bestätigen' : 'Einwilligung entfernen');
  if (!ok) {
    checkbox.checked = !desired;
    return;
  }
  togglePhotoConsent(id, desired);
}

// Preserve v84 role labels in exports and printed lists.
function exportCategoryLabel(cat) {
  return (
    {
      sternsinger: '⭐ Sternsinger',
      begleiter: '👥 Begleiter',
      mittagessen: '🍽️ Mittagessen',
      helfer: '🛠️ Helfer',
    }[cat] || cat
  );
}
function exportRoleLabel(person) {
  return getPersonRoles(person).map(exportCategoryLabel).join(' · ') || '—';
}
