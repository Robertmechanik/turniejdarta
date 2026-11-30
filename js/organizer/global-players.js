/* Globalna baza zawodnikow. Dostep tylko dla organizatora (rola sprawdzana po stronie Supabase). */
(() => {
  const db = window.turniejSupabaseClient;
  if (!db) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let allPlayers = [];
  let showAllPlayers = false;
  const say = (msg, error=false) => { const el=$('globalPlayerFeedback'); if(el){el.textContent=msg;el.classList.toggle('error',error);} };

  async function loadGlobalPlayers() {
    const host=$('globalPlayerList'); if(!host) return;
    host.textContent='Ładowanie bazy zawodników...';
    const {data,error}=await db.from('players')
      .select('id,first_name,last_name,club_name,nickname,user_id,is_active,created_at,registrations(id,status,submitted_at,tournament:tournaments(name,tournament_date))')
      .order('last_name',{ascending:true}).order('first_name',{ascending:true});
    if(error){host.innerHTML=`<p class="error">Nie udało się pobrać zawodników: ${esc(error.message)}</p>`;return;}
    allPlayers=data||[];
    const clubs=[...new Set(allPlayers.map(p=>(p.club_name||'Brak').trim()||'Brak'))].sort((a,b)=>a.localeCompare(b,'pl'));
    const filter=$('globalClubFilter'); if(filter){const old=filter.value;filter.innerHTML='<option value="">Wszystkie kluby</option>'+clubs.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');filter.value=clubs.includes(old)?old:'';}
    render();
  }
  function render(){
    const host=$('globalPlayerList');if(!host)return;
    const q=($('globalPlayerSearch')?.value||'').trim().toLocaleLowerCase('pl');
    const club=$('globalClubFilter')?.value||'';
    if (!q && !club && !showAllPlayers) { host.innerHTML='<p class="info">Lista jest ukryta. Wpisz co najmniej 2 znaki imienia, nazwiska, klubu lub nicku albo wybierz klub. Możesz też wyświetlić całą bazę.</p>'; return; }
    if (q.length === 1 && !club && !showAllPlayers) { host.innerHTML='<p class="info">Wpisz jeszcze jeden znak, aby zawęzić wyszukiwanie.</p>'; return; }
    const rows=allPlayers.filter(p=>{
      const pClub=(p.club_name||'Brak').trim()||'Brak';
      const hay=[p.first_name,p.last_name,pClub,p.nickname,p.user_id].join(' ').toLocaleLowerCase('pl');
      return (!q||hay.includes(q))&&(!club||pClub===club);
    });
    host.innerHTML=rows.length?rows.map(p=>{
      const history=(p.registrations||[]).slice().sort((a,b)=>new Date(b.submitted_at)-new Date(a.submitted_at));
      const hist=history.length?history.map(r=>`<li>${esc(r.tournament?.name||'Turniej')} — ${esc(({approved:'zatwierdzony',pending:'oczekuje',rejected:'odrzucony'})[r.status]||r.status)}${r.tournament?.tournament_date?' ('+esc(new Date(r.tournament.tournament_date).toLocaleDateString('pl-PL'))+')':''}</li>`).join(''):'<li>Brak historii turniejów.</li>';
      return `<article class="global-player-card" data-id="${esc(p.id)}"><div class="panel-heading"><div><b>${esc(p.first_name)} ${esc(p.last_name)}</b><div class="global-player-meta">Klub: ${esc(p.club_name||'Brak')} · Nick: ${esc(p.nickname||'—')} · ${p.user_id?'Konto powiązane':'Bez konta'} · ${p.is_active?'Aktywny':'Archiwalny'}</div></div><div class="global-player-actions"><button type="button" class="secondary" data-action="reset" data-id="${esc(p.id)}" ${p.user_id?'':'disabled'}>Wyślij reset hasła</button><button type="button" class="${p.is_active?'danger':'secondary'}" data-action="toggle" data-id="${esc(p.id)}">${p.is_active?'Archiwizuj':'Przywróć'}</button><button type="button" class="danger" data-action="delete" data-id="${esc(p.id)}">Usuń trwale</button></div></div>
      <details><summary>Edytuj dane zawodnika</summary><form class="registration-form global-edit-form" data-id="${esc(p.id)}"><label>Imię<input name="first_name" required maxlength="80" value="${esc(p.first_name)}"></label><label>Nazwisko<input name="last_name" required maxlength="80" value="${esc(p.last_name)}"></label><label>Klub<input name="club_name" maxlength="80" value="${esc(p.club_name||'')}"></label><label>Nick<input name="nickname" maxlength="40" value="${esc(p.nickname||'')}"></label><button type="submit">Zapisz zmiany</button></form></details>
      ${p.user_id?'':`<details><summary>Powiąż z istniejącym kontem</summary><form class="registration-form global-link-form" data-id="${esc(p.id)}"><label>Adres e-mail konta zawodnika<input type="email" name="email" required autocomplete="off" placeholder="zawodnik@example.com"></label><button type="submit">Powiąż konto</button></form></details>`}
      <details><summary>Historia turniejów (${history.length})</summary><ul>${hist}</ul></details></article>`;
    }).join(''):'<p>Nie znaleziono zawodników.</p>';
  }
  $('globalPlayerSearch')?.addEventListener('input',()=>{showAllPlayers=false;render();});
  $('globalClubFilter')?.addEventListener('change',()=>{showAllPlayers=false;render();});
  $('globalPlayerShowAll')?.addEventListener('click',()=>{showAllPlayers=true;render();});
  $('globalPlayerAddForm')?.addEventListener('submit',async e=>{
    e.preventDefault();const f=e.currentTarget,btn=f.querySelector('button[type="submit"]');const values={p_first_name:f.elements.first_name.value.trim(),p_last_name:f.elements.last_name.value.trim(),p_club_name:f.elements.club_name.value.trim()||'Brak',p_nickname:f.elements.nickname.value.trim()||null};
    if(btn)btn.disabled=true;say('Dodawanie zawodnika...');
    try{const {data,error}=await db.rpc('admin_create_player',values);if(error)throw error;if(!data?.success)throw new Error(data?.message||'Nie udało się dodać zawodnika.');f.reset();say('Zawodnik został dodany do bazy.');await loadGlobalPlayers();}
    catch(err){say(err.message||'Błąd dodawania.',true);}finally{if(btn)btn.disabled=false;}
  });
  $('globalPlayerList')?.addEventListener('submit',async e=>{
    const f=e.target.closest('.global-edit-form');if(!f)return;e.preventDefault();const btn=f.querySelector('button[type="submit"]');if(btn)btn.disabled=true;
    const id=f.dataset.id,values={first_name:f.elements.first_name.value.trim(),last_name:f.elements.last_name.value.trim(),club_name:f.elements.club_name.value.trim()||'Brak',nickname:f.elements.nickname.value.trim()||null,updated_at:new Date().toISOString()};
    try{
      const {data,error}=await db.rpc('admin_update_player_profile',{
        p_player_id:id,
        p_first_name:values.first_name,
        p_last_name:values.last_name,
        p_club_name:values.club_name,
        p_nickname:values.nickname
      });
      if(error)throw error;
      if(!data?.success)throw new Error(data?.message||'Nie udało się zapisać zawodnika.');
      say('Dane zawodnika zostały zapisane.');
      await loadGlobalPlayers();
    }
    catch(err){alert('Nie udało się zapisać zawodnika: '+(err.message||err));}
    finally{if(btn)btn.disabled=false;}
  });
  $('globalPlayerList')?.addEventListener('submit',async e=>{
    const f=e.target.closest('.global-link-form');if(!f)return;e.preventDefault();
    const btn=f.querySelector('button[type="submit"]');if(btn)btn.disabled=true;
    try{
      const {data,error}=await db.rpc('admin_link_player_account',{p_player_id:f.dataset.id,p_email:f.elements.email.value.trim()});
      if(error)throw error;
      if(!data?.success)throw new Error(data?.message||'Nie udało się powiązać konta.');
      alert(data.archived_empty_profile_id ? 'Konto zostało powiązane z wybranym profilem. Pusty profil techniczny utworzony przy rejestracji został zarchiwizowany.' : 'Konto zostało powiązane z profilem zawodnika.');await loadGlobalPlayers();
    }catch(err){alert('Nie udało się powiązać konta: '+(err.message||err));}
    finally{if(btn)btn.disabled=false;}
  });
  $('globalPlayerList')?.addEventListener('click',async e=>{
    const b=e.target.closest('button[data-action]');if(!b)return;const p=allPlayers.find(x=>x.id===b.dataset.id);if(!p)return;
    if(b.dataset.action==='toggle'){
      const next=!p.is_active;if(!confirm(next?`Przywrócić profil ${p.first_name} ${p.last_name}?`:`Zarchiwizować profil ${p.first_name} ${p.last_name}? Profil i historia pozostaną w bazie.`))return;
      const {error}=await db.from('players').update({is_active:next,updated_at:new Date().toISOString()}).eq('id',p.id);if(error){alert(error.message);return;}await loadGlobalPlayers();
    } else if(b.dataset.action==='reset'){
      if(!p.user_id)return;const {data:email,error}=await db.rpc('admin_get_player_email',{p_player_id:p.id});if(error||!email){alert('Nie udało się pobrać adresu e-mail konta: '+(error?.message||'brak adresu'));return;}
      if(!confirm(`Wysłać link do resetowania hasła na ${email}?`))return;const {error:sendError}=await db.auth.resetPasswordForEmail(email);if(sendError)alert('Nie udało się wysłać wiadomości: '+sendError.message);else alert('Wysłano wiadomość z linkiem do resetowania hasła.');
    } else if(b.dataset.action==='delete'){
      const label=`${p.first_name} ${p.last_name}`;
      if(!confirm(`TRWAŁE USUNIĘCIE: ${label}. Konto logowania i dane osobowe zostaną usunięte, a w archiwalnych turniejach pozostanie anonimowy wpis „Usunięty zawodnik”. Tej operacji nie można cofnąć. Kontynuować?`))return;
      b.disabled=true;
      try {
        const {data,error}=await db.functions.invoke('delete-player-account',{body:{action:'admin',player_id:p.id}});
        if(error)throw error;
        if(!data?.success)throw new Error(data?.message||'Nie udało się usunąć zawodnika.');
        alert('Dane osobowe zostały usunięte. Historia turniejów pozostała anonimowa.');
        await loadGlobalPlayers();
      } catch(err) { alert('Nie udało się usunąć zawodnika: '+(err.message||err)); b.disabled=false; }
    }
  });
  window.loadGlobalPlayers=loadGlobalPlayers;
  // Inicjalne sprawdzenie istniejącej sesji; panel i tak jest ukryty dla zwykłego zawodnika.
  db.auth.onAuthStateChange((_event, session)=>{if(session){setTimeout(async()=>{const {data:ok}=await db.rpc('has_role',{required_role:'organizer'});if(ok===true)loadGlobalPlayers();},0);}});
  (async()=>{const {data}=await db.auth.getSession();if(data?.session){const {data:ok}=await db.rpc('has_role',{required_role:'organizer'});if(ok===true)loadGlobalPlayers();}})();
})();
