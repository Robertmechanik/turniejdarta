
/* Turniej Darta – konta zawodników. Moduł niezależny od istniejącego app.js. */
(() => {
  const config = window.TURNIEJ_CONFIG?.supabase;
  if (!config?.url || !config?.key || !window.supabase?.createClient) return;
  const client = window.supabase.createClient(config.url, config.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  const root = document.getElementById('playerAccountArea');
  if (!root) return;
  const $ = id => document.getElementById(id);
  const say = (id, message, error = false) => {
    const el = $(id); if (el) { el.textContent = message || ''; el.classList.toggle('error', !!error); }
  };
  const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  function displaySignedOut() {
    $('playerSignedIn')?.classList.add('hidden');
    $('playerSignIn')?.classList.remove('hidden');
    $('playerSignUp')?.classList.add('hidden');
    say('playerAccountFeedback', '');
  }
  function displaySignedIn() {
    $('playerSignedIn')?.classList.remove('hidden');
    $('playerSignIn')?.classList.add('hidden');
    $('playerSignUp')?.classList.add('hidden');
  }
  async function loadProfileAndEntries(user) {
    displaySignedIn();
    const email = user.email || '—';
    $('playerAccountEmail').textContent = email;
    const { data: profile, error: profileError } = await client.from('players')
      .select('id,first_name,last_name,class_name,nickname,is_active')
      .eq('user_id', user.id).maybeSingle();
    if (profileError) {
      say('playerAccountFeedback', 'Zalogowano, ale nie udało się pobrać profilu: ' + profileError.message, true);
      $('playerProfileSummary').textContent = '';
      $('myTournamentList').innerHTML = '<p>Nie można pobrać danych profilu.</p>';
      return;
    }
    if (!profile) {
      say('playerAccountFeedback', 'Konto nie ma jeszcze przypisanego profilu zawodnika. Skontaktuj się z organizatorem.', true);
      $('playerProfileSummary').textContent = '';
      $('myTournamentList').innerHTML = '<p>Brak powiązanego profilu.</p>';
      return;
    }
    $('playerProfileSummary').innerHTML = `<p><b>${escapeHtml(profile.first_name)} ${escapeHtml(profile.last_name)}</b></p><p>Klasa: ${escapeHtml(profile.class_name || '—')}</p><p>Nick: ${escapeHtml(profile.nickname || '—')}</p><p>Status: ${profile.is_active ? 'Aktywny' : 'Nieaktywny'}</p>`;
    const { data: regs, error: regError } = await client.from('registrations')
      .select('id,status,submitted_at,tournament:tournaments(id,name,status,tournament_date)')
      .eq('player_id', profile.id).order('submitted_at', { ascending: false });
    if (regError) {
      $('myTournamentList').innerHTML = `<p class="error">Nie udało się pobrać turniejów: ${escapeHtml(regError.message)}</p>`;
      return;
    }
    const statusText = {pending:'Oczekuje na zatwierdzenie', approved:'Zatwierdzony', rejected:'Odrzucony'};
    $('myTournamentList').innerHTML = (regs || []).length ? regs.map(r => {
      const t = r.tournament || {};
      const date = t.tournament_date ? new Date(t.tournament_date).toLocaleString('pl-PL') : 'Termin nieustalony';
      return `<article class="notice"><b>${escapeHtml(t.name || 'Turniej')}</b><p>Termin: ${escapeHtml(date)}</p><p>Status zgłoszenia: ${escapeHtml(statusText[r.status] || r.status)}</p><p>Status turnieju: ${escapeHtml(t.status || '—')}</p></article>`;
    }).join('') : '<p>Nie masz jeszcze zgłoszeń do turniejów.</p>';
  }
  async function refresh() {
    const { data, error } = await client.auth.getSession();
    if (error || !data.session) { displaySignedOut(); return; }
    await loadProfileAndEntries(data.session.user);
  }
  $('playerShowSignUp')?.addEventListener('click', () => {
    $('playerSignIn')?.classList.add('hidden'); $('playerSignUp')?.classList.remove('hidden'); say('playerAccountFeedback','');
  });
  $('playerShowSignIn')?.addEventListener('click', () => {
    $('playerSignUp')?.classList.add('hidden'); $('playerSignIn')?.classList.remove('hidden'); say('playerAccountFeedback','');
  });
  $('playerSignUpForm')?.addEventListener('submit', async e => {
    e.preventDefault(); const f = e.currentTarget, btn = f.querySelector('button[type="submit"]');
    const first = f.elements.first_name.value.trim(), last = f.elements.last_name.value.trim();
    const email = f.elements.email.value.trim(), password = f.elements.password.value;
    if (btn) btn.disabled = true; say('playerAccountFeedback','Tworzenie konta...');
    try {
      const { data, error } = await client.auth.signUp({ email, password, options: { data: {
        first_name: first, last_name: last, nickname: f.elements.nickname.value.trim() || null,
        class_name: f.elements.class_name.value.trim() || null
      }}});
      if (error) throw error;
      if (data.session) await loadProfileAndEntries(data.user);
      else say('playerAccountFeedback','Konto utworzone. Sprawdź pocztę i potwierdź adres e-mail, a następnie zaloguj się.');
      f.reset();
    } catch (err) { say('playerAccountFeedback',err.message || 'Nie udało się utworzyć konta.',true); }
    finally { if (btn) btn.disabled = false; }
  });
  $('playerSignInForm')?.addEventListener('submit', async e => {
    e.preventDefault(); const f=e.currentTarget, btn=f.querySelector('button[type="submit"]');
    if(btn)btn.disabled=true; say('playerAccountFeedback','Logowanie...');
    try { const {data,error}=await client.auth.signInWithPassword({email:f.elements.email.value.trim(),password:f.elements.password.value}); if(error)throw error; await loadProfileAndEntries(data.user); f.reset(); }
    catch(err){say('playerAccountFeedback',err.message || 'Nie udało się zalogować.',true)} finally {if(btn)btn.disabled=false}
  });
  $('playerForgotPassword')?.addEventListener('click', async () => {
    const email = $('playerSignInForm')?.elements.email.value.trim();
    if(!email){say('playerAccountFeedback','Najpierw wpisz adres e-mail w formularzu logowania.');return;}
    say('playerAccountFeedback','Wysyłanie linku do zmiany hasła...');
    const {error}=await client.auth.resetPasswordForEmail(email);
    say('playerAccountFeedback',error ? error.message : 'Jeśli konto istnieje, wysłaliśmy link do zmiany hasła.');
  });
  $('playerSignOut')?.addEventListener('click', async () => { const {error}=await client.auth.signOut(); if(error)say('playerAccountFeedback',error.message,true); else displaySignedOut(); });
  client.auth.onAuthStateChange((_event, session) => { if (!session) displaySignedOut(); });
  refresh();
})();
