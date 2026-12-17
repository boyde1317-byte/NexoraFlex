import assert from 'node:assert/strict';
import { disableAiForChat } from '../src/lib/aiChatControl.js';

function setup(session) {
  const calls = { groups: [], users: [], sessions: [], contexts: [] };
  const db = {
    setGroup: (...args) => calls.groups.push(args),
    setUser: (...args) => calls.users.push(args),
  };
  const dependencies = {
    m: null,
    db,
    botScope: 'bot-a',
    getActiveAiSession: (scope, chat) => {
      assert.equal(scope, 'bot-a');
      assert.equal(chat, session.chatJid);
      return session;
    },
    clearAiSession: (...args) => calls.sessions.push(args),
    clearConversation: (key) => calls.contexts.push(key),
  };
  return { calls, dependencies };
}

const groupSession = {
  chatJid: '120363000000000000@g.us',
  conversationKey: 'group:120363000000000000@g.us:user:15550000000@s.whatsapp.net',
};
const group = setup(groupSession);
group.dependencies.m = {
  isGroup: true,
  from: groupSession.chatJid,
  sender: '15551111111@s.whatsapp.net',
};
assert.equal(disableAiForChat(group.dependencies), true);
assert.deepEqual(group.calls.groups, [[groupSession.chatJid, { chatbot: false }]]);
assert.deepEqual(group.calls.users, []);
assert.deepEqual(group.calls.sessions, [['bot-a', groupSession.chatJid]]);
assert.deepEqual(group.calls.contexts, [
  groupSession.conversationKey,
  `group:${groupSession.chatJid}:user:${group.dependencies.m.sender}`,
]);

const dmSession = {
  chatJid: '15552222222@s.whatsapp.net',
  conversationKey: 'dm:15552222222@s.whatsapp.net',
};
const dm = setup(dmSession);
dm.dependencies.m = {
  isGroup: false,
  from: dmSession.chatJid,
  sender: dmSession.chatJid,
};
assert.equal(disableAiForChat(dm.dependencies), true);
assert.deepEqual(dm.calls.users, [[dmSession.chatJid, { chatbot: false }]]);
assert.deepEqual(dm.calls.groups, []);
assert.deepEqual(dm.calls.sessions, [['bot-a', dmSession.chatJid]]);
assert.deepEqual(dm.calls.contexts, [dmSession.conversationKey]);

console.log('AI chat control regression tests passed.');
