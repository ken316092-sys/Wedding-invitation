import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth, setPersistence, browserSessionPersistence, onAuthStateChanged, signInWithEmailAndPassword, signOut} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {getFirestore, doc, collection, onSnapshot, getDocFromServer, runTransaction, serverTimestamp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {startHandbook} from './handbook.js';

const main = document.querySelector('#main');
const status = document.querySelector('#localState');
function message(text) {
  main.textContent = text;
  status.textContent = '婚禮當日手冊';
}

async function connect() {
  const project = 'ken-vanessa-rundown-2026';
  const manifest = 'https://firestore.googleapis.com/v1/projects/' + project
    + '/databases/(default)/documents/weddingHandbooks/ken-vanessa';
  const response = await fetch(manifest, {cache:'no-store'});
  if (!response.ok) throw new Error('手冊暫時無法讀取，請稍後重新整理。');
  const {fields} = await response.json();
  if (!fields?.open?.booleanValue) { message('婚禮手冊現已關閉。'); return; }
  const firebaseConfig = JSON.parse(fields.clientConfig?.stringValue || '{}');
  if (firebaseConfig.projectId !== project || !firebaseConfig.apiKey) throw new Error('手冊尚未完成連線設定。');
  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);
  const auth = getAuth(app);
  const root = doc(db, 'weddingHandbooks', 'ken-vanessa');
  const edits = collection(root, 'edits');
  let page, editor = false, loading = false, generation = 0, stopEdits;
  await setPersistence(auth, browserSessionPersistence);
  async function allowed(user) {
    if (!user) return false;
    const grant = await getDocFromServer(doc(root,'staff',user.uid));
    return grant.exists();
  }
  onAuthStateChanged(auth, async user => {
    try {
      const permitted = await allowed(user);
      if ((auth.currentUser?.uid || null) !== (user?.uid || null)) return;
      editor = permitted;
    } catch { editor = false; }
    page?.setEditor(editor);
  });
  const guestList = collection(root,'receptionGuests');
  const api = {
    watchGuests(next,fail) {
      return onSnapshot(guestList,{includeMetadataChanges:true},snapshot=>{
        if (!snapshot.metadata.hasPendingWrites) next(snapshot.docs.map(d=>({...d.data(),id:d.id})),!snapshot.metadata.fromCache);
      },fail);
    },
    async changeGuest(id,field,value,expected) {
      if (!['checked','note'].includes(field)) throw new Error('無效欄位。');
      try {
        await runTransaction(db,async tx=>{
          const ref=doc(guestList,id), snapshot=await tx.get(ref);
          if (!snapshot.exists()) throw new Error('賓客名單已更新，請重新整理。');
          const current=snapshot.data()[field];
          if(current===value)return;
          if(current!==expected)throw new Error('其他人啱啱更新咗呢項資料，請重新打開核對。');
          tx.update(ref,{[field]:value});
        });
      } catch(error) {
        if(error.code)throw new Error('未能儲存，請檢查網絡再試。');
        throw error;
      }
    },
    async login(pin) {
      const bytes = new TextEncoder().encode(project + '/editor/' + pin);
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
      const account = Array.from(digest.slice(0,16),b=>b.toString(16).padStart(2,'0')).join('')+'@login.invalid';
      const {user} = await signInWithEmailAndPassword(auth,account,pin);
      if (!await allowed(user)) { await signOut(auth); throw new Error('未獲編輯權限。'); }
      editor = true;
      page?.setEditor(true);
    },
    async logout() {
      await signOut(auth);
      editor = false;
      page?.setEditor(false);
    },
    async save(id, fields, expectedRevision) {
      if (!editor || !auth.currentUser) throw new Error('請重新解鎖編輯。');
      const ref = doc(edits,id);
      await runTransaction(db,async transaction => {
        const previous = await transaction.get(ref);
        const revision = previous.exists() ? previous.data().revision : 0;
        if (revision !== expectedRevision) throw new Error('其他工作人員已更新呢項資料。請關閉編輯，再開最新版本。');
        transaction.set(ref, {fields:{...(previous.data()?.fields || {}),...fields},revision:revision+1,updatedAt:serverTimestamp()});
      });
    }
  };
  function suspend(text) {
    generation++;
    stopEdits?.(); stopEdits = undefined;
    loading = false;
    if (page) { page.dispose(); page = undefined; }
    message(text);
  }
  async function load() {
    if (loading || page) return;
    loading = true;
    const version = generation;
    try {
      const base = await getDocFromServer(doc(root,'content','rundown'));
      if (version !== generation) return;
      if (!base.exists()) { suspend('手冊資料尚未就緒。'); return; }
      const seed = JSON.parse(base.data().payload);
      stopEdits = onSnapshot(edits,{includeMetadataChanges:true},snapshot => {
        if (version !== generation || snapshot.metadata.hasPendingWrites) return;
        if (!page && snapshot.metadata.fromCache) return;
        const patch = {}, revisions = {};
        let latest = '';
        for (const row of snapshot.docs) {
          const edit = row.data();
          patch[row.id] = edit.fields;
          revisions[row.id] = edit.revision;
          const iso = edit.updatedAt?.toDate().toISOString();
          if (iso && iso > latest) latest = iso;
        }
        if (!page) page = startHandbook(seed,api,editor);
        page.sync(patch,revisions,latest,snapshot.metadata.fromCache);
        loading = false;
      },() => suspend('手冊暫時無法讀取。請重新整理以核對開放狀態。'));
    } catch {
      if (version === generation) suspend('未能載入婚禮資料。請檢查網絡後重新整理。');
    }
  }
  onSnapshot(root,{includeMetadataChanges:true},snapshot => {
    if (snapshot.metadata.fromCache) return;
    if (!snapshot.exists() || snapshot.data().open !== true) { suspend('婚禮手冊現已關閉。'); return; }
    load();
  },()=>suspend('未能連接婚禮手冊。請稍後重新整理。'));
}
connect().catch(error=>message(error.message?.startsWith('手冊') ? error.message : '暫時未能連接。請檢查網絡後重新整理。'));

