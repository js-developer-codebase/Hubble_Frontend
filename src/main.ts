import './style.css';
import { io, Socket } from 'socket.io-client';
import axios from 'axios';

const API_URL = 'http://localhost:3000';
let socket: Socket | null = null;
let currentUser: { id: string; email: string; username: string } | null = null;
let authToken: string | null = null;
let selectedUser: { _id: string; email: string; username: string } | null = null;
let messages: any[] = [];

// Check for stored auth on init
function checkStoredAuth() {
  const stored = localStorage.getItem('authToken');
  const userStr = localStorage.getItem('currentUser');
  if (stored && userStr) {
    authToken = stored;
    currentUser = JSON.parse(userStr);
    return true;
  }
  return false;
}

async function init() {
  const app = document.querySelector<HTMLDivElement>('#app')!;

  if (checkStoredAuth()) {
    connectWebSocket();
    showChatInterface();
  } else {
    showAuthForm();
  }
}

function showAuthForm() {
  const app = document.querySelector<HTMLDivElement>('#app')!;

  app.innerHTML = `
    <div class="auth-container">
      <div class="auth-form">
        <h2>Hubble Chat</h2>
        <div class="auth-tabs">
          <button id="loginTab" class="auth-tab active">Login</button>
          <button id="registerTab" class="auth-tab">Register</button>
        </div>
        
        <div id="loginForm" class="tab-content active">
          <input type="email" id="loginEmail" placeholder="Email" required />
          <input type="password" id="loginPassword" placeholder="Password" required />
          <button id="loginBtn">Login</button>
          <div id="loginError" class="error-message"></div>
        </div>
        
        <div id="registerForm" class="tab-content">
          <input type="text" id="registerUsername" placeholder="Username" required />
          <input type="email" id="registerEmail" placeholder="Email" required />
          <input type="password" id="registerPassword" placeholder="Password (min 6 characters)" required />
          <button id="registerBtn">Register</button>
          <div id="registerError" class="error-message"></div>
        </div>
      </div>
    </div>
  `;

  // Tab switching
  document.querySelector('#loginTab')!.addEventListener('click', () => {
    document.querySelector('#loginTab')!.classList.add('active');
    document.querySelector('#registerTab')!.classList.remove('active');
    document.querySelector('#loginForm')!.classList.add('active');
    document.querySelector('#registerForm')!.classList.remove('active');
  });

  document.querySelector('#registerTab')!.addEventListener('click', () => {
    document.querySelector('#registerTab')!.classList.add('active');
    document.querySelector('#loginTab')!.classList.remove('active');
    document.querySelector('#registerForm')!.classList.add('active');
    document.querySelector('#loginForm')!.classList.remove('active');
  });

  // Login
  document.querySelector('#loginBtn')!.addEventListener('click', login);
  document.querySelector('#loginPassword')!.addEventListener('keypress', (e: any) => {
    if (e.key === 'Enter') login();
  });

  // Register
  document.querySelector('#registerBtn')!.addEventListener('click', register);
  document.querySelector('#registerPassword')!.addEventListener('keypress', (e: any) => {
    if (e.key === 'Enter') register();
  });
}

async function login() {
  const email = (document.querySelector('#loginEmail') as HTMLInputElement).value.trim();
  const password = (document.querySelector('#loginPassword') as HTMLInputElement).value;
  const errorEl = document.querySelector('#loginError')! as HTMLElement;

  if (!email || !password) {
    errorEl.textContent = 'Please enter email and password';
    return;
  }

  try {
    const res = await axios.post(`${API_URL}/auth/login`, { email, password });
    authToken = res.data.access_token;
    currentUser = res.data.user;

    // Store auth
    localStorage.setItem('authToken', authToken!);
    localStorage.setItem('currentUser', JSON.stringify(currentUser));

    connectWebSocket();
    showChatInterface();
  } catch (error: any) {
    errorEl.textContent = error.response?.data?.message || 'Login failed';
    console.error('Login error:', error);
  }
}

async function register() {
  const username = (document.querySelector('#registerUsername') as HTMLInputElement).value.trim();
  const email = (document.querySelector('#registerEmail') as HTMLInputElement).value.trim();
  const password = (document.querySelector('#registerPassword') as HTMLInputElement).value;
  const errorEl = document.querySelector('#registerError')! as HTMLElement;

  if (!username || !email || !password) {
    errorEl.textContent = 'Please fill all fields';
    return;
  }

  if (password.length < 6) {
    errorEl.textContent = 'Password must be at least 6 characters';
    return;
  }

  try {
    const res = await axios.post(`${API_URL}/auth/register`, { username, email, password });
    authToken = res.data.access_token;
    currentUser = res.data.user;

    // Store auth
    localStorage.setItem('authToken', authToken!);
    localStorage.setItem('currentUser', JSON.stringify(currentUser));

    connectWebSocket();
    showChatInterface();
  } catch (error: any) {
    errorEl.textContent = error.response?.data?.message || 'Registration failed';
    console.error('Registration error:', error);
  }
}

function connectWebSocket() {
  if (!authToken) return;

  socket = io(API_URL, {
    auth: {
      token: authToken
    }
  });

  socket.on('connect', () => {
    console.log('Connected to WebSocket');
  });

  socket.on('message', (msg) => {
    console.log('Received message:', msg);
    messages.push(msg);
    renderMessages();
  });

  socket.on('error', (error) => {
    console.error('Socket error:', error);
  });
}

async function showChatInterface() {
  const app = document.querySelector<HTMLDivElement>('#app')!;

  app.innerHTML = `
    <div class="container">
      <div class="user-list">
        <div class="user-list-header">
          <h2>Users</h2>
          <button id="logoutBtn" class="logout-btn">Logout</button>
        </div>
        <div class="current-user">
          <div class="username">${currentUser?.username}</div>
          <div class="email">${currentUser?.email}</div>
        </div>
        <div id="userList"></div>
      </div>
      <div class="chat-window">
        <div class="chat-header">
          <h3 id="chatTitle">Select a user to chat</h3>
        </div>
        <div class="messages" id="messages"></div>
        <div class="chat-input">
          <input type="text" id="messageInput" placeholder="Type a message..." />
          <button id="sendBtn">Send</button>
        </div>
      </div>
    </div>
  `;

  document.querySelector('#logoutBtn')!.addEventListener('click', logout);
  document.querySelector('#sendBtn')!.addEventListener('click', sendMessage);
  document.querySelector('#messageInput')!.addEventListener('keypress', (e: any) => {
    if (e.key === 'Enter') sendMessage();
  });

  await loadUsers();
}

function logout() {
  localStorage.removeItem('authToken');
  localStorage.removeItem('currentUser');
  authToken = null;
  currentUser = null;
  selectedUser = null;
  messages = [];
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  showAuthForm();
}

async function loadUsers() {
  try {
    const res = await axios.get(`${API_URL}/users`, {
      headers: {
        Authorization: `Bearer ${authToken}`
      }
    });
    const users = res.data.filter((u: any) => u._id !== currentUser?.id);

    const userList = document.querySelector('#userList')!;
    userList.innerHTML = users.map((u: any) => `
      <div class="user-item" data-id="${u._id}">
        <div class="user-info">
          <div class="username">${u.username}</div>
          <div class="email">${u.email}</div>
        </div>
        <div class="status ${u.online ? 'online' : 'offline'}">${u.online ? 'Online' : 'Offline'}</div>
      </div>
    `).join('');

    document.querySelectorAll('.user-item').forEach(item => {
      item.addEventListener('click', () => {
        const id = item.getAttribute('data-id')!;
        const user = users.find((u: any) => u._id === id);
        selectUser(user);
      });
    });
  } catch (error: any) {
    console.error('Failed to load users:', error);
    if (error.response?.status === 401) {
      logout(); // Token expired
    }
  }
}

function selectUser(user: any) {
  selectedUser = user;
  document.querySelector('#chatTitle')!.textContent = `Chat with ${user.username} (${user.email})`;

  document.querySelectorAll('.user-item').forEach(item => {
    item.classList.remove('active');
  });
  document.querySelector(`[data-id="${user._id}"]`)?.classList.add('active');

  // Load message history for this conversation
  if (socket) {
    socket.emit('getMessages', { otherUserId: user._id });
    socket.once('messages', (msgs: any[]) => {
      messages = msgs;
      renderMessages();
    });
  }
}

function renderMessages() {
  const messagesEl = document.querySelector('#messages')!;

  console.log('Rendering messages. Total:', messages.length);

  const filtered = messages.filter(m => {
    // Extract IDs handling both populated objects and raw strings
    const fromId = m.fromUserId && typeof m.fromUserId === 'object' ? m.fromUserId._id : m.fromUserId;
    const toId = m.toUserId && typeof m.toUserId === 'object' ? m.toUserId._id : m.toUserId;

    // Handle both id and _id for users
    const currentUserId = currentUser?.id || currentUser?._id;
    const selectedUserId = selectedUser?.id || selectedUser?._id;

    if (!currentUserId || !selectedUserId) return false;

    const fromStr = String(fromId);
    const toStr = String(toId);
    const currStr = String(currentUserId);
    const selStr = String(selectedUserId);

    // Check if message belongs to this conversation
    return (fromStr === currStr && toStr === selStr) ||
      (fromStr === selStr && toStr === currStr);
  });

  console.log('Filtered messages:', filtered.length);

  messagesEl.innerHTML = filtered.map(m => {
    const fromId = m.fromUserId && typeof m.fromUserId === 'object' ? m.fromUserId._id : m.fromUserId;
    const currentUserId = currentUser?.id || currentUser?._id;
    const isSent = String(fromId) === String(currentUserId);

    return `
      <div class="message ${isSent ? 'sent' : 'received'}">
        <div class="content">${m.content}</div>
        <div class="timestamp">${new Date(m.timestamp || m.createdAt).toLocaleTimeString()}</div>
      </div>
    `;
  }).join('');

  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function sendMessage() {
  if (!selectedUser || !socket) return;

  const input = document.querySelector('#messageInput') as HTMLInputElement;
  const content = input.value.trim();
  if (!content) return;

  const message = {
    toUserId: selectedUser._id,
    content
  };

  socket.emit('message', message);
  input.value = '';
}

init();
