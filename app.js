let players = [];
let currentGroups = [];
let bracketRounds = [];

const excelFile = document.getElementById('excelFile');
excelFile.addEventListener('change', (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  if (!window.XLSX) { alert('Nie udało się załadować biblioteki Excel. Sprawdź połączenie z internetem.'); return; }
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const workbook = XLSX.read(new Uint8Array(e.target.result), {type:'array'});
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, {defval:''});
      const normalize = (s) => String(s).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
      players = rows.map(row => {
        const keys = Object.keys(row);
        const get = (...names) => { const key = keys.find(k => names.includes(normalize(k))); return key ? String(row[key]).trim() : ''; };
        const first = get('imie'); const last = get('nazwisko'); const cls = get('klasa');
        return first && last ? `${first} ${last}${cls ? ` (${cls})` : ''}` : '';
      }).filter(Boolean);
      document.getElementById('fileStatus').textContent = `Wczytano z pliku ${file.name}: ${players.length} zawodników.`;
      document.getElementById('stats').textContent = '';
      document.getElementById('groupsContainer').innerHTML = '';
      document.getElementById('qualifierPanel').classList.add('hidden');
      document.getElementById('playoffContainer').innerHTML = '';
      if (!players.length) alert('Plik odczytano, ale nie znaleziono wierszy z kolumnami Imię i Nazwisko.');
    } catch (err) { console.error(err); alert('Nie udało się odczytać pliku. Sprawdź arkusz i nagłówki kolumn.'); }
  };
  reader.readAsArrayBuffer(file);
});

function shuffle(array){ for(let i=array.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[array[i],array[j]]=[array[j],array[i]];} }
function generateGroups(){
  if(!players.length){alert('Najpierw wczytaj plik Excel.');return;}
  const groupCount = Number(document.getElementById('groups').value);
  const advance = Number(document.getElementById('advance').value);
  const boards = Number(document.getElementById('boards').value);
  if(!Number.isInteger(groupCount)||groupCount<1||groupCount>26){alert('Liczba grup musi wynosić od 1 do 26.');return;}
  if(!Number.isInteger(advance)||advance<1){alert('Liczba awansujących z grupy musi być większa od zera.');return;}
  if(advance*groupCount>players.length){alert(`Wybrano ${groupCount} grup i ${advance} awansujących z każdej (łącznie ${groupCount*advance}), ale jest tylko ${players.length} zawodników.`);return;}
  const pool=[...players];shuffle(pool);currentGroups=Array.from({length:groupCount},()=>[]);
  pool.forEach((p,i)=>currentGroups[i%groupCount].push(p));
  let html='';
  currentGroups.forEach((group,i)=>{const letter=String.fromCharCode(65+i);html+=`<div class="grupa"><h3>Grupa ${letter}</h3><ol>${group.map(p=>`<li>${escapeHtml(p)}</li>`).join('')}</ol></div>`;});
  document.getElementById('groupsContainer').innerHTML=html;
  document.getElementById('stats').innerHTML=`Zawodników: <b>${players.length}</b> | Grup: <b>${groupCount}</b> | Awans: <b>${advance} / grupę</b> | Tarcze: <b>${boards}</b>`;
  document.getElementById('playoffContainer').innerHTML='';
  renderQualifierChoices(advance);
  document.getElementById('qualifierPanel').classList.remove('hidden');
  document.getElementById('qualifierPanel').scrollIntoView({behavior:'smooth',block:'start'});
}
function renderQualifierChoices(advance){
  let html='';
  currentGroups.forEach((group,index)=>{
    const letter=String.fromCharCode(65+index);
    html+=`<div class="qualifier-group"><h3>Grupa ${letter}</h3>`;
    for(let n=0;n<advance;n++){
      html+=`<label>Awansujący ${n+1}: <select class="qualifier-select" data-group="${index}" data-slot="${n}">${group.map(p=>`<option value="${escapeAttr(p)}" ${n===0?'selected':''}>${escapeHtml(p)}</option>`).join('')}</select></label>`;
    }
    html+='</div>';
  });
  document.getElementById('qualifiers').innerHTML=html;
}
function generatePlayoff(){
  const selections=[...document.querySelectorAll('.qualifier-select')].map(s=>s.value);
  if(!selections.length){alert('Brak zawodników zakwalifikowanych do Playoff.');return;}
  if(new Set(selections).size!==selections.length){alert('Ten sam zawodnik został wybrany więcej niż raz. Sprawdź awansujących.');return;}
  const entrants=[...selections];shuffle(entrants);
  let size=1;while(size<entrants.length)size*=2;
  const padded=[...entrants];while(padded.length<size)padded.push(null);
  bracketRounds=[];
  const first=[];
  for(let i=0;i<size/2;i++)first.push({p1:padded[i]||null,p2:padded[size-1-i]||null,s1:'',s2:'',winner:null});
  bracketRounds.push(first);
  while(bracketRounds[bracketRounds.length-1].length>1){const prev=bracketRounds[bracketRounds.length-1];bracketRounds.push(Array.from({length:prev.length/2},()=>({p1:null,p2:null,s1:'',s2:'',winner:null})));}
  updateBracket();
  document.getElementById('playoffContainer').scrollIntoView({behavior:'smooth',block:'start'});
}
function updateBracket(){
  // Propagate winners and bye players from round to round; scores are best interpreted as legs/points, ties do not advance.
  for(let r=0;r<bracketRounds.length;r++){
    const round=bracketRounds[r];
    round.forEach(m=>{m.winner=null;if(m.p1&&!m.p2)m.winner=m.p1;else if(m.p2&&!m.p1)m.winner=m.p2;else if(m.p1&&m.p2&&m.s1!==''&&m.s2!==''&&Number(m.s1)!==Number(m.s2))m.winner=Number(m.s1)>Number(m.s2)?m.p1:m.p2;});
    if(r<bracketRounds.length-1){const next=bracketRounds[r+1];round.forEach((m,i)=>{const target=next[Math.floor(i/2)];if(i%2===0)target.p1=m.winner;else target.p2=m.winner;});}
  }
  let html='<div class="panel playoff"><h2>🏆 Drabinka Playoff</h2><p class="info">Wpisz wyniki meczów. Zwycięzca przechodzi automatycznie do następnej rundy. Przy remisie zwycięzca nie jest wyłaniany.</p><div class="bracket">';
  bracketRounds.forEach((round,r)=>{const roundName=roundNameFor(r,bracketRounds.length);html+=`<div class="round"><h3>${roundName}</h3>`;round.forEach((m,i)=>{html+=`<div class="match"><div class="match-label">Mecz ${i+1}</div>${playerRow(m.p1,m.s1,'s1',r,i)}${playerRow(m.p2,m.s2,'s2',r,i)}${m.winner?`<div class="info winner">➡ Awans: ${escapeHtml(m.winner)}</div>`:(m.p1&&m.p2&&m.s1!==''&&m.s2!==''&&Number(m.s1)===Number(m.s2)?'<div class="info">Remis – wpisz rozstrzygający wynik</div>':'')}</div>`;});html+='</div>';});html+='</div></div>';
  const champion=bracketRounds.length&&bracketRounds.at(-1)[0]?.winner;if(champion)html+=`<div class="champion">🥇 Zwycięzca turnieju: ${escapeHtml(champion)}</div>`;
  document.getElementById('playoffContainer').innerHTML=html;
}
function playerRow(player,score,key,r,i){if(!player)return `<div class="player-row loser"><span>— wolny los —</span></div>`;return `<div class="player-row ${bracketRounds[r][i].winner===player?'winner':''}"><span>${escapeHtml(player)}</span><input type="number" min="0" step="1" value="${score}" aria-label="Wynik ${escapeAttr(player)}" onchange="setScore(${r},${i},'${key}',this.value)"></div>`;}
function setScore(r,i,key,value){bracketRounds[r][i][key]=value;updateBracket();}
function roundNameFor(r,total){const remaining=total-r;const names={1:'Finał',2:'Półfinały',3:'Ćwierćfinały',4:'1/8 finału',5:'1/16 finału'};return names[remaining]||`Runda ${r+1}`;}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function escapeAttr(value){return escapeHtml(value);}
