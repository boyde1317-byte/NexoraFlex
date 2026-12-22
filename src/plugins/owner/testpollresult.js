// Edit text here
const TEXT = {
  description: "Render-test prefilled poll results. Usage: .testpollresult [quiz]",
  pollName: "NEXORA ALPHA — best bot?",
  quizName: "NEXORA ALPHA — quiz results",
  optionNexora: "Nexora",
  optionOthers: "Others",
};

export default {
  name: 'testpollresult',
  aliases: ['pollresulttest'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 3000,
  execute: async ({ m, sock, args }) => {
    const quiz = (args?.[0] || '').toLowerCase() === 'quiz';
    // Fork dispatch: { pollResult } becomes pollResultSnapshotMessage,
    // or pollResultSnapshotMessageV3 when pollType is 1 (quiz).
    return sock.sendMessage(m.from, {
      pollResult: {
        name: quiz ? TEXT.quizName : TEXT.pollName,
        votes: [
          { name: TEXT.optionNexora, voteCount: 999 },
          { name: TEXT.optionOthers, voteCount: 3 },
        ],
        pollType: quiz ? 1 : 0,
      },
    }, { quoted: m });
  },
};
