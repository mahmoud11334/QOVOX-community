import { initializeApp }    from "https://www.gstatic.com/firebasejs/12.10.0/firebase-app.js";
import { getFirestore, collection, addDoc, onSnapshot, query, orderBy, serverTimestamp, getDocs } from "https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js";

const app = initializeApp({
  apiKey:            "AIzaSyBBjma50O8jUjoff_RiU50OCIFxxVcMF74",
  authDomain:        "qovoxcom.firebaseapp.com",
  projectId:         "qovoxcom",
  storageBucket:     "qovoxcom.firebasestorage.app",
  messagingSenderId: "162160813947",
  appId:             "1:162160813947:web:496858e67401e94b1d3fde",
  measurementId:     "G-4ZD8LYLZ3R"
});
const db = getFirestore(app);

let chatOpen      = false;
let chatLoaded    = false;
let replyTo       = null;
let whisperTarget = null;
let allUsers      = [];
let cachedMe      = { name: '', img: 'img/hamer.png', status: 'pending' };

async function initChatUser() {
  const docId = sessionStorage.getItem('userDocId');
  cachedMe.name = sessionStorage.getItem('userName') || 'مجهول';
  if (!docId) return;
  try {
    const { getFirestore: gf, doc, getDoc } = await import("https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js");
    const snap = await getDoc(doc(db, 'users', docId));
    if (snap.exists()) {
      cachedMe.img    = snap.data().profileImage || 'img/hamer.png';
      cachedMe.status = snap.data().status       || 'pending';
    }
  } catch {}
}

function badges(status) {
  const g = `<img src="img/gro.png" class="msg-badges" style="width:13px;height:13px;object-fit:contain" title="داخل المجموعة">`;
  if (status === 'own')   return `<img src="img/own.png"   style="width:13px;height:13px;object-fit:contain" title="Owner"><img src="img/ser.png" style="width:13px;height:13px;object-fit:contain" title="خدمة الأعضاء">${g}`;
  if (status === 'coown') return `<img src="img/coown.png" style="width:13px;height:13px;object-fit:contain" title="Team leader"><img src="img/ser.png" style="width:13px;height:13px;object-fit:contain" title="خدمة الأعضاء">${g}`;
  return g;
}

function fmtTime(ts) {
  if (!ts) return '';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
}

function renderMsg(data, id) {
  const me       = cachedMe.name;
  const isWhisp  = data.statusmsg === 'whisper';
  const whisTo   = data.whisperTo || '';
  const whisFrom = data.user      || '';

  if (isWhisp && whisTo !== me && whisFrom !== me) return '';

  const replyHTML = data.replyTo ? `
    <div class="msg-reply-preview" onclick="scrollToMsg('${data.replyTo.id}')">
      <strong>${data.replyTo.user}</strong>
      ${data.replyTo.msg.substring(0, 60)}${data.replyTo.msg.length > 60 ? '...' : ''}
    </div>` : '';

  const whisperTagHTML = isWhisp
    ? `<span class="whisper-tag">← همس ${whisFrom === me ? 'إلى ' + whisTo : 'من ' + whisFrom}</span>`
    : '';

  return `
    <div class="chat-msg ${isWhisp ? 'whisper-msg' : ''}" id="msg-${id}">
      <img src="${data.userImg || 'img/hamer.png'}" class="msg-avatar" alt="" onerror="this.src='img/hamer.png'">
      <div class="msg-body">
        <div class="msg-top">
          <span class="msg-name">${data.user || '؟'}</span>
          <span class="msg-badges">${badges(data.status || 'pending')}</span>
          ${whisperTagHTML}
          <span class="msg-time">${fmtTime(data.date)}</span>
        </div>
        ${replyHTML}
        <div class="msg-text">${(data.msg || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\n/g,'<br>')}</div>
      </div>
      ${!isWhisp ? `<button class="msg-reply-btn" onclick="setReply('${id}','${(data.user||'').replace(/'/g,"\\'")}','${(data.msg||'').substring(0,60).replace(/'/g,"\\'")}')">↩</button>` : ''}
    </div>
  `;
}

function scrollBottom() {
  const el = document.getElementById('chatMessages');
  if (el) el.scrollTop = el.scrollHeight;
}

window.scrollToMsg = function(id) {
  const el = document.getElementById('msg-' + id);
  if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.style.background = 'rgba(139,0,0,.12)'; setTimeout(() => el.style.background = '', 1200); }
};

function startChatListener() {
  const q = query(collection(db, 'chat'), orderBy('date', 'asc'));
  onSnapshot(q, snap => {
    const el = document.getElementById('chatMessages');
    if (!el) return;
    const wasBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    let html = '';
    let lastDay = '';
    snap.docs.forEach(d => {
      const data = d.data();
      const day  = data.date?.toDate ? data.date.toDate().toLocaleDateString('ar-EG') : '';
      if (day && day !== lastDay) {
        html += `<div class="chat-day-divider">${day}</div>`;
        lastDay = day;
      }
      html += renderMsg(data, d.id);
    });
    el.innerHTML = html || '<div style="text-align:center;padding:30px;color:#1a1a1a;font-size:13px">لا رسائل بعد — كن أول من يتحدث</div>';
    if (wasBottom) scrollBottom();
  });
}

window.toggleChat = async function() {
  chatOpen = !chatOpen;
  const panel = document.getElementById('chatPanel');
  const fab   = document.getElementById('chatFab');
  if (chatOpen) {
    panel.classList.add('on');
    fab.style.opacity = '0';
    fab.style.pointerEvents = 'none';
    if (!chatLoaded) {
      chatLoaded = true;
      await initChatUser();
      await loadAllUsers();
      startChatListener();
    }
    setTimeout(scrollBottom, 100);
  } else {
    panel.classList.remove('on');
    fab.style.opacity = '1';
    fab.style.pointerEvents = 'auto';
    closeWhisperPicker();
  }
};

async function loadAllUsers() {
  try {
    const snap = await getDocs(collection(db, 'users'));
    allUsers   = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch {}
}

window.setReply = function(id, user, msg) {
  replyTo = { id, user, msg };
  document.getElementById('chatReplyBar').style.display  = 'flex';
  document.getElementById('replyBarText').textContent    = `${user}: ${msg}`;
  document.getElementById('chatInput').focus();
};

window.cancelReply = function() {
  replyTo = null;
  document.getElementById('chatReplyBar').style.display = 'none';
};

window.cancelWhisper = function() {
  whisperTarget = null;
  document.getElementById('chatWhisperBar').style.display    = 'none';
  document.getElementById('whisperToggleBtn').classList.remove('active');
};

window.openWhisperPicker = async function() {
  const picker   = document.getElementById('whisperPicker');
  const backdrop = document.getElementById('whisperPickerBackdrop');
  const list     = document.getElementById('whisperPickerList');
  const me       = cachedMe.name;
  const others   = allUsers.filter(u => u.name !== me);

  list.innerHTML = others.length
    ? others.map(u => `
        <div class="wp-member" onclick="selectWhisper('${u.name.replace(/'/g,"\\'")}','${(u.profileImage||'img/hamer.png').replace(/'/g,"\\'")}')">
          <img src="${u.profileImage || 'img/hamer.png'}" alt="" onerror="this.src='img/hamer.png'">
          <span class="wp-member-name">${u.name}</span>
        </div>
      `).join('')
    : '<div style="padding:16px;text-align:center;color:#333;font-size:13px">لا يوجد أعضاء آخرون</div>';

  picker.style.display   = 'block';
  backdrop.style.display = 'block';
};

window.closeWhisperPicker = function() {
  document.getElementById('whisperPicker').style.display          = 'none';
  document.getElementById('whisperPickerBackdrop').style.display  = 'none';
};

window.selectWhisper = function(name) {
  whisperTarget = name;
  document.getElementById('whisperTargetName').textContent        = name;
  document.getElementById('chatWhisperBar').style.display         = 'flex';
  document.getElementById('whisperToggleBtn').classList.add('active');
  closeWhisperPicker();
  document.getElementById('chatInput').focus();
};

window.chatKey = function(e) {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMsg(); }
};

window.sendMsg = async function() {
  const inp  = document.getElementById('chatInput');
  const text = inp.value.trim();
  if (!text) return;
  inp.value = '';

  const payload = {
    user:      cachedMe.name,
    userImg:   cachedMe.img,
    status:    cachedMe.status,
    msg:       text,
    statusmsg: whisperTarget ? 'whisper' : 'public',
    date:      serverTimestamp(),
  };

  if (whisperTarget) payload.whisperTo = whisperTarget;
  if (replyTo)       payload.replyTo   = replyTo;

  try {
    await addDoc(collection(db, 'chat'), payload);
    cancelReply();
  } catch {}
};