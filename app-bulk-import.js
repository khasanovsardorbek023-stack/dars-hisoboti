// Google Sheets / Excel dan o‘quvchilarni ism + telefon bilan ommaviy import qilish.
(function setupStudentPasteImport(){
  function cleanText(v){
    return String(v ?? '').replace(/^['=]+/, '').replace(/\u00a0/g,' ').trim();
  }

  function phoneDigits(v){
    return cleanText(v).replace(/\D/g,'');
  }

  function looksLikePhone(v){
    const d = phoneDigits(v);
    return d.length >= 7 && d.length <= 15;
  }

  function formatPhone(v){
    const raw = cleanText(v);
    const d = phoneDigits(raw);
    if (!d) return '';
    if (d.startsWith('998') && d.length === 12) return '+' + d;
    if (raw.startsWith('+')) return '+' + d;
    return d;
  }

  const blocked = new Set([
    'no','№','students name',"students' name",'student name','phone number','phone','telefon',
    'holati','holat','status','keldi','kelmadi','kech qoldi','kech qolib keldi',
    'topshirildi','topshirmadi','topshirilmadi','chala topshirildi',
    'bajarilgan','bajarilingan','bajarilmagan','bajarilinmagan','chala bajarilgan','chala bajarilingan',
    'alo',"a'lo",'yaxshi',"o'rtacha",'o‘rtacha','qoniqarli','qoniqarsiz',
    'time','days'
  ]);

  function looksLikeName(v){
    const s = cleanText(v);
    if (!s || s.length < 2 || s.length > 80) return false;
    const low = s.toLowerCase().replace(/[.:]+$/,'').trim();
    if (blocked.has(low)) return false;
    if (/^\d+$/.test(s)) return false;
    if (looksLikePhone(s)) return false;
    if (!/[A-Za-zÀ-žА-Яа-яЎўҚқҒғҲҳ]/.test(s)) return false;
    return true;
  }

  function parsePastedStudents(text){
    const rows = String(text || '').replace(/\r/g,'').split('\n');
    const out = [];

    for (const line of rows){
      if (!line.trim()) continue;
      const cells = line.includes('\t') ? line.split('\t') : [line];
      const cleaned = cells.map(cleanText).filter(Boolean);
      if (!cleaned.length) continue;

      let phone = '';
      const phoneCell = cleaned.find(looksLikePhone);
      if (phoneCell) phone = formatPhone(phoneCell);

      let name = '';
      // Google Sheets'da odatda: No | Ism | Telefon | ...
      for (const cell of cleaned){
        if (looksLikeName(cell)){
          name = cell;
          break;
        }
      }

      if (!name) continue;
      const low = name.toLowerCase();
      if (low.includes('student') || low.includes('phone number') || low.includes('students name')) continue;
      out.push({name:name.replace(/\s+/g,' ').trim(), phone});
    }

    // Paste ichidagi takrorlarni ham olib tashlaymiz.
    const seen = new Set();
    return out.filter(s => {
      const key = (phoneDigits(s.phone) || '') + '|' + s.name.toLowerCase().replace(/\s+/g,' ').trim();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function normalizeNameKey(v){
    return String(v || '').toLowerCase().replace(/[’‘ʻʼ]/g,"'").replace(/\s+/g,' ').trim();
  }

  function createStudent(name, phone){
    return {
      id: uid('st'),
      name,
      phone: phone || '',
      attendance: null,
      vocab: null,
      grammar: null,
      homework: null,
      speaking: null,
      participation: null,
      quiz: null
    };
  }

  function previewImport(){
    const ta = $('bulkPasteArea');
    const preview = $('bulkPastePreview');
    if (!ta || !preview) return;
    const parsed = parsePastedStudents(ta.value);
    if (!parsed.length){
      preview.innerHTML = '<span style="color:#888">Hali o‘quvchi aniqlanmadi.</span>';
      return;
    }
    const sample = parsed.slice(0,5).map((s,i) =>
      '<div style="padding:3px 0"><b>'+(i+1)+'. '+esc(s.name)+'</b>'+(s.phone?' — '+esc(s.phone):'')+'</div>'
    ).join('');
    preview.innerHTML = '<div style="font-weight:800;margin-bottom:5px">✅ '+parsed.length+' ta o‘quvchi aniqlandi</div>'+sample+
      (parsed.length>5?'<div style="color:#777;margin-top:4px">… va yana '+(parsed.length-5)+' ta</div>':'');
  }

  function importParsedStudents(){
    const ta = $('bulkPasteArea');
    if (!ta) return;
    const parsed = parsePastedStudents(ta.value);
    if (!parsed.length){
      toast('O‘quvchilar aniqlanmadi');
      return;
    }

    const g = group();
    let added = 0, updated = 0, skipped = 0;

    parsed.forEach(item => {
      const pkey = phoneDigits(item.phone);
      const nkey = normalizeNameKey(item.name);
      const existing = (g.students || []).find(s => {
        const samePhone = pkey && phoneDigits(s.phone) === pkey;
        const sameName = nkey && normalizeNameKey(s.name) === nkey;
        return samePhone || sameName;
      });

      if (existing){
        if (!String(existing.phone || '').trim() && item.phone){
          existing.phone = item.phone;
          updated++;
        } else {
          skipped++;
        }
        return;
      }

      g.students.push(createStudent(item.name, item.phone));
      added++;
    });

    g.roster = g.students.map(s => s.name);
    saveLocal();
    closeModal();
    render();
    toast(added+' ta qo‘shildi'+(updated ? ', '+updated+' ta raqam to‘ldirildi' : '')+(skipped ? ', '+skipped+' ta takror o‘tkazildi' : ''));
  }

  function openBulkPasteImport(){
    const html = `
      <div class="sub" style="margin-bottom:9px;line-height:1.45">
        Google Sheets’da <b>ism-familiya va telefon raqami</b> qatorlarini belgilang → <b>Ctrl+C</b> → shu maydonga <b>Ctrl+V</b>.
        No, holat va boshqa ustunlar birga ko‘chsa ham tizim ism va telefonni ajratishga harakat qiladi.
      </div>
      <textarea id="bulkPasteArea" class="input" style="min-height:220px;resize:vertical" placeholder="Masalan:
Turg‘unboyev Abdumalik    998941571456
Akramova Muxlisa          998941571456
To‘lqinboyeva Durdona     998952630384"></textarea>
      <div id="bulkPastePreview" style="margin-top:10px;padding:10px;border:1px solid #ececf4;border-radius:10px;background:#fafaff;font-size:12px">
        <span style="color:#888">Bu yerga Google Sheets’dan nusxa qo‘ying.</span>
      </div>
    `;
    showModal('📥 Ro‘yxatni nusxadan qo‘shish', html, importParsedStudents, true);
    $('modalOk').textContent = '📥 O‘quvchilarni qo‘shish';
    $('modalOk').className = 'btn primary';
    setTimeout(() => {
      const ta = $('bulkPasteArea');
      if (ta){
        ta.addEventListener('input', previewImport);
        ta.focus();
      }
    },0);
  }

  function addImportButton(){
    const tools = document.querySelector('.student-tools');
    if (!tools || $('bulkImportStudentsBtn')) return;
    const btn = document.createElement('button');
    btn.id = 'bulkImportStudentsBtn';
    btn.className = 'btn soft';
    btn.textContent = '📥 Ro‘yxatni nusxadan qo‘shish';
    btn.onclick = openBulkPasteImport;
    const groupsBtn = $('groupsBtn');
    tools.insertBefore(btn, groupsBtn || $('studentCount') || null);
  }

  addImportButton();
  setTimeout(addImportButton,0);

  const baseRenderBulkImport = render;
  render = function(){
    baseRenderBulkImport();
    addImportButton();
  };
})();