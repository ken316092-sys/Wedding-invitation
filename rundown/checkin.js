// The directory lives in Firestore so the handbook's open/closed setting applies here too.
export function receptionDesk(api, escape, notify) {
  let root, unsubscribe, records = [], available = false;
  let side = '', group = '', query = '', waitingOnly = false;
  const pending = new Set();
  const e = escape;
  const searchKey = text => text.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
  function detach() {
    unsubscribe?.();
    unsubscribe = null;
    root = null;
    records = [];
    available = false;
  }
  function paint() {
    if (!root) return;
    const scoped = records.filter(r => !side || r.side === side);
    const groups = [...new Map(scoped.map(r => [r.groupOrder,r])).values()];
    const select = root.querySelector('.deskGroup');
    select.innerHTML = '<option value="">全部組別</option>' + groups.map(r =>
      '<option value="'+r.groupOrder+'">'+e(r.group)+(r.table?' · 枱 '+e(r.table):'')+'</option>').join('');
    select.value = group;
    const needle = searchKey(query);
    const shown = scoped.filter(r => (!group || String(r.groupOrder) === group) && (!waitingOnly || !r.checked) &&
      (!needle || searchKey([r.label,r.group,r.table,r.side,r.note].join(' ')).includes(needle)));
    const count = records.filter(r=>r.checked).length;
    root.querySelector('.deskCount').textContent = records.length ? '已到 '+count+' ／ '+records.length+' 位' : '';
    root.querySelector('.deskState').textContent = available ? '' : '等候連線，確認最新簽到狀態…';
    let last = -1;
    root.querySelector('.deskRows').innerHTML = shown.map(r => {
      const header = r.groupOrder === last ? '' : '<h3 class="deskGroupTitle">'+e(r.side)+' · '+e(r.group)+'<small>場地枱號 '+e(r.table || '待定')+'</small></h3>';
      last=r.groupOrder;
      const disabled = !available || pending.has(r.id) ? ' disabled' : '';
      return header+'<article class="guestRow'+(r.checked?' arrived':'')+'" data-guest="'+e(r.id)+'">'+
        '<button class="attendance" aria-pressed="'+r.checked+'"'+disabled+'><span class="tickBox" aria-hidden="true">'+(r.checked?'✓':'')+'</span>'+
        '<span class="guestName"><small>原序 '+r.position+'</small><b>'+e(r.label)+'</b></span><span class="guestState">'+(pending.has(r.id)?'儲存中':r.checked?'已到':'未到')+'</span></button>'+
        '<button class="guestNote"'+disabled+' aria-label="'+e(r.label)+' 備註"><strong>備註</strong> '+e(r.note || '＋ 新增')+'</button></article>';
    }).join('') || (available ? '<p class="empty">冇符合條件嘅賓客。</p>' : '');
  }
  function mount(main) {
    if (root && main.contains(root)) return;
    detach();
    main.innerHTML='<section class="desk"><div class="sectionHead"><h2>婚宴簽到表</h2><b class="deskCount"></b></div>'+
      '<div class="deskFilters"><input class="deskFind field" type="search" aria-label="搜尋賓客" placeholder="搜尋姓名、稱呼或枱號"><select class="deskSide filter" aria-label="男家或女家"><option value="">兩家賓客</option><option>女家</option><option>男家</option></select>'+
      '<select class="deskGroup filter" aria-label="分組"></select><label><input type="checkbox" class="deskWait"> 只睇未到</label></div>'+
      '<p class="deskState" role="status">正在載入簽到表…</p><div class="deskRows"></div>'+
      '<dialog class="noteDialog" aria-label="賓客備註"><form><h3></h3><label>備註<textarea class="field" maxlength="500" rows="4"></textarea></label><p role="status"></p><div class="actions"><button type="button" class="secondary cancelNote">取消</button><button type="submit" class="primary">儲存備註</button></div></form></dialog></section>';
    root=main.querySelector('.desk');
    const panel=root;
    const finder=root.querySelector('.deskFind'), picker=root.querySelector('.deskSide'), wait=root.querySelector('.deskWait');
    finder.value=query; picker.value=side; wait.checked=waitingOnly;
    finder.oninput=()=>{query=finder.value;paint()};
    picker.onchange=()=>{side=picker.value;group='';paint()};
    wait.onchange=()=>{waitingOnly=wait.checked;paint()};
    root.querySelector('.deskGroup').onchange=ev=>{group=ev.target.value;paint()};
    const dlg=root.querySelector('dialog'), form=dlg.querySelector('form'), input=form.querySelector('textarea'), feedback=form.querySelector('[role=status]');
    let original;
    const cancel=dlg.querySelector('.cancelNote');
    cancel.onclick=()=>dlg.close();
    dlg.oncancel=ev=>{if(cancel.disabled)ev.preventDefault()};
    form.onsubmit=async ev=>{
      ev.preventDefault(); ev.stopPropagation();
      const value=input.value.trim(), save=form.querySelector('[type=submit]');
      if (!original || save.disabled) return;
      if(value===original.note){dlg.close();return}
      save.disabled=cancel.disabled=true;
      try {await api.changeGuest(original.id,'note',value,original.note);dlg.close();notify('備註已儲存')}
      catch(error){feedback.textContent=error.message}
      finally{save.disabled=cancel.disabled=false}
    };
    root.querySelector('.deskRows').onclick=async ev=>{
      const btn=ev.target.closest('button'), id=btn?.closest('[data-guest]')?.dataset.guest;
      const r=records.find(row=>row.id===id);
      if(!r || !available || pending.has(id)) return;
      if(btn.classList.contains('guestNote')){
        original={...r};input.value=r.note;feedback.textContent='';
        dlg.querySelector('h3').textContent=r.label;dlg.showModal();input.focus();return;
      }
      pending.add(id);paint();
      try{await api.changeGuest(id,'checked',!r.checked,r.checked)}
      catch(error){notify(error.message)}
      finally{pending.delete(id);paint()}
    };
    unsubscribe=api.watchGuests((rows,online)=>{
      if(root!==panel)return;
      records=rows.sort((a,b)=>a.groupOrder-b.groupOrder||a.position-b.position);
      available=online;paint();
    },()=>{if(root===panel){available=false;paint();root.querySelector('.deskState').textContent='未能連接簽到表，請重新整理。'}});
  }
  return {mount,detach};
}
