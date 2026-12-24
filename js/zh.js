/**
 * The language tab: questions and directions in English or Traditional Chinese.
 * Answers, letters, team names, buttons and every other choice stay in English on purpose.
 */
import { prefs, esc } from './core.js';

const D = {
  'Join a Game': '加入遊戲', 'Room code from your teacher': '輸入老師給你的房間代碼', 'Classroom Projection': '教室投影',
  'Choose your team': '選擇你的隊伍', 'Team access code from your teacher': '老師給你的隊伍密碼', 'Team nickname (optional)': '隊伍暱稱（可以不填）',
  'The teacher has locked this room.': '老師已經鎖上這個房間。', 'No room has that code. Check it and try again.': '找不到這個代碼的房間。請檢查後再試一次。', 'Room codes have 6 letters and numbers.': '房間代碼由 6 個英文字母和數字組成。',
  'That team access code is not right.': '隊伍密碼不正確。', 'This room has closed.': '這個房間已經關閉。', 'This room has expired.': '這個房間已經過期。', 'That game has already ended.': '那場遊戲已經結束。', 'Too many attempts. Please wait a minute and try again.': '嘗試太多次了。請等一分鐘再試。',
  'Connected. Waiting for your teacher to start.': '已連線，等老師開始遊戲。', 'Reconnecting…': '正在重新連線…', 'Connection lost. Hold on, reconnecting.': '連線中斷了。請稍等，正在重新連線。',
  'Choose your character': '選擇你的角色', 'Kangaroo color': '袋鼠顏色', Hat: '帽子', 'Outfits you earn by playing': '玩遊戲就能得到的服裝', 'This team was opened for a new device': '這一隊已經改用另一台裝置', 'Your teacher disconnected this team': '老師已中斷這一隊的連線', 'Ask your teacher to press Allow back in, then tap the button.': '請老師按下 Allow back in，然後你再點按鈕。',
  'Your team takes the lead!': '你們領先了！', 'Guess the word!': '猜猜看是哪個字！', '3 right in a row earns a power-up': '連續答對 3 個字母，可以得到一個道具', 'Use one to make room for more': '先用掉一個，才有空間再拿',
  'Choose a letter!': '選一個字母！', 'Choose your answer!': '選出你的答案！', 'Not that one. The wind dimmed a lantern.': '不是這個。風吹暗了一盞燈籠。', 'Not that one, but your shield saved a lantern!': '不是這個，但護盾保住了一盞燈籠！', 'One wrong answer is gone.': '少了一個錯誤的答案。', 'Level 1: Easy': '第一級：簡單', 'Level 2: Medium': '第二級：中等', 'Level 3: Hard': '第三級：困難', 'Fresh start! Choose a letter.': '重新開始！選一個字母。', 'Paused': '暫停', 'Go!': '開始！', 'So close!': '就差一點！', 'Here is a new word.': '新的字來了。',
  'Shield on! The next wrong letter costs nothing.': '護盾啟動！下一個猜錯的字母不扣燈籠。', 'Double points until this word is over!': '這個字結束前，得分加倍！', 'Your teacher skipped that one. Here is a new word.': '老師跳過了那一題。新的字來了。',
  'Connection lost': '連線中斷', 'Your letters and score are safe. This screen comes back by itself as soon as the internet returns.': '你的字母和分數都還在。網路恢復後，畫面會自動回來。', 'Your teacher paused the game. The clock has stopped.': '老師暫停了遊戲，計時也停止了。',
  'Final wager': '最後一搏', 'Final wager!': '最後一搏！', 'Final word!': '最後一個字！', 'How many points will you risk?': '你們要押多少分？', 'Give it your best': '盡全力吧', 'The last word is about': '最後一個字的主題是', 'It starts when every team is ready.': '每一隊都準備好就開始。', 'Finish it to win your wager. Miss it and you lose it.': '完成這個字就贏得押的分數，沒完成就會失去。',
  'Get ready': '準備好', 'Your teacher is choosing a question for you.': '老師正在為你們選題目。', 'You will join in as soon as a round starts.': '新的回合一開始，你們就會加入。',
  'You reached the flag!': '你們到達旗子了！', 'Good try! The lanterns need a rest.': '很棒的嘗試！燈籠需要休息一下。', 'Time is up! Good effort.': '時間到！你們很努力。', 'Here is the answer': '答案是', 'Round finished': '這一回合結束', 'Marathon finished!': '馬拉松結束！',
  'Perfect word! A baby joey joined you.': '完美！一隻小袋鼠加入你們了。', 'New outfit': '新服裝', 'Waiting for your teacher.': '等待老師。', 'The other teams are still playing.': '其他隊伍還在進行中。', 'Adventure complete!': '冒險完成！',
  'New word!': '新的字！', 'Your teacher picked this one for you': '這是老師為你們選的', 'Solve as many words as you can': '盡量完成越多字越好', 'Same Word Challenge': '同字挑戰', 'Different Word Challenge': '不同字挑戰', 'Word Marathon': '單字馬拉松', 'Teacher-Controlled Challenge': '老師出題挑戰',
  'Scan to join': '掃描加入遊戲', 'Room locked': '房間已上鎖', 'or type the room code': '或輸入房間代碼', 'How to play': '遊戲玩法', 'This question is in English only.': '這一題只有英文。',
  'Five teams, one hidden word. Guess the letters and race across the bridge.': '五個隊伍，一個神祕單字。猜字母，衝過吊橋！',
  'Your teacher opens a room. Scan the picture code or type the room code.': '老師會開一個房間。掃描 QR 碼，或輸入房間代碼。', 'Pick your team and dress your character. One device plays for each team.': '選擇隊伍，打扮你的角色。每一隊用一台裝置來玩。', 'Read the clue, talk it over, then tap a letter. Every place it appears is filled in.': '看提示，一起討論，然後點一個字母。這個字母出現的每個位置都會填上。',
  'Right letters carry you along the bridge. Wrong ones make the wind blow, and one lantern goes dim.': '猜對了，角色會沿著吊橋前進。猜錯了會起風，一盞燈籠會變暗。', 'Stuck? A hint fills in one letter but costs a few points.': '卡住了嗎？提示會填上一個字母，但會扣一些分數。', 'Finish the word to reach the flag, and watch the live ranking!': '完成單字就能到達旗子，也別忘了看即時排名！'
};
const P = [
  [/^Yes! ([A-Z]) is in the word\.$/, '答對了！單字裡有 $1。'], [/^Yes, ([A-Z])! You earned (.+)\.$/, '答對了，$1！你們得到道具：$2。'], [/^No ([A-Z]), but your shield saved a lantern!$/, '沒有 $1，但護盾保住了一盞燈籠！'], [/^No ([A-Z]) this time\. The wind dimmed a lantern\.$/, '這次沒有 $1。風吹暗了一盞燈籠。'],
  [/^(\d+) more seconds!$/, '多了 $1 秒！'], [/^Free letter: ([A-Z])$/, '免費字母：$1'], [/^Your hint: the letter ([A-Z])\.$/, '你的提示：字母 $1。'], [/^Your teacher gave you the letter ([A-Z])!$/, '老師送你們字母 $1！'],
  [/^Your teacher added (\d+) seconds\.$/, '老師加了 $1 秒。'], [/^Your teacher took (\d+) seconds off the clock\.$/, '老師減了 $1 秒。'], [/^Your teacher changed your score by (-?\d+)\.$/, '老師調整了你們的分數：$1。'],
  [/^Yes! (.+)\. On to the next word! Here is a new word\.$/, '答對了！$1。繼續下一個字！'], [/^It was (.+)\. Here is a new word\.$/, '答案是 $1。新的字來了。'], [/^So close! Here is a new word\.$/, '就差一點！新的字來了。'],
  [/^Starts in (\d+)$/, '$1 秒後開始'], [/^Next round in (\d+)$/, '$1 秒後進入下一回合'], [/^(\d+) points locked in$/, '已押 $1 分'], [/^(\d+) points are on the line$/, '這一題押了 $1 分'], [/^Round (\d+)$/, '第 $1 回合'], [/^(\d+) words? completed$/, '完成了 $1 個字'], [/^(.+): (-?\d+) points, (\d+) words? completed$/, '$1：$2 分，完成了 $3 個字']
];
const C = { 'Word families': '字族', 'First sounds': '字首的聲音', Rhymes: '押韻', 'Short vowels': '短母音', 'Long vowels': '長母音', Blends: '子音群', 'Letter teams': '字母組合', 'Compound words': '複合字', Prefixes: '字首', Suffixes: '字尾', 'Prefixes and suffixes': '字首和字尾', 'Word roots': '字根', Syllables: '音節', 'Word math': '單字加法', Opposites: '反義字', Synonyms: '同義字', Homophones: '同音字', 'Sentence sense': '句子理解', 'Greek and Latin roots': '希臘文和拉丁文字根', 'Academic words': '學科用字', Mammals: '哺乳動物', Birds: '鳥類', Insects: '昆蟲', Reptiles: '爬蟲類', 'Sea animals': '海洋動物', Animals: '動物', Writing: '書寫', Paper: '紙類', Tools: '工具', Room: '教室', Bags: '袋子', Art: '美術', Books: '書籍', Idioms: '慣用語', Sayings: '諺語', Greetings: '問候語', 'Polite words': '禮貌用語', 'Describing words': '形容詞', 'Everyday phrases': '日常用語', Phrases: '片語', Adjectives: '形容詞', Verbs: '動詞', Nouns: '名詞', Food: '食物', Drinks: '飲料', Fruits: '水果', Vegetables: '蔬菜', Nature: '自然', Sports: '運動', Places: '地方', Jobs: '職業', History: '歷史', Transport: '交通', Music: '音樂', Media: '媒體', Games: '遊戲', Adventure: '冒險', Celebrations: '慶祝', Travel: '旅行', Landforms: '地形', World: '世界', Oceans: '海洋', Deserts: '沙漠', Biomes: '生態區', Continents: '大陸', Geography: '地理', Geometry: '幾何', Numbers: '數字', Operations: '運算', Measurement: '測量', Algebra: '代數', Physics: '物理', 'Earth science': '地球科學', Chemistry: '化學', Biology: '生物', 'Human body': '人體', Space: '太空', Science: '科學', General: '綜合' };

let allowed = true;
export const chinese = () => allowed && prefs.get('lang', 'en') === 'zh';
/** The teacher can switch the tab off for a room. */
export function allowChinese(on) { if (allowed === on) return; const was = chinese(); allowed = on; sync(); if (was !== chinese()) tell(); }
/** A direction in the language of this device. Unknown text stays as it is. */
export function T(en) { if (!chinese() || !en) return en; if (D[en]) return D[en]; for (const [re, zh] of P) if (re.test(en)) return en.replace(re, zh); return en; }
export const cat = c => (chinese() && Object.hasOwn(C, c ?? '') ? C[c] : c);
/** Text that follows the tab by itself, for screens that are not redrawn. */
export const live = en => `<span data-t="${esc(en)}">${esc(T(en))}</span>`;
export const langTabs = () => `<div class="lang" role="group" aria-label="Language for questions and directions" ${allowed ? '' : 'hidden'}><button type="button" data-lang="en" aria-pressed="${!chinese()}">English</button><button type="button" data-lang="zh" lang="zh-Hant" aria-pressed="${chinese()}">繁體中文</button></div>`;

const sync = () => { for (const b of document.querySelectorAll('.lang')) { b.hidden = !allowed; for (const x of b.children) x.setAttribute('aria-pressed', (x.dataset.lang === 'zh') === chinese()); } };
function tell() { sync(); for (const n of document.querySelectorAll('[data-t]')) n.textContent = T(n.dataset.t); document.dispatchEvent(new Event('hangaroo:lang')); }
document.addEventListener('click', e => { const l = e.target.closest('[data-lang]')?.dataset.lang; if (!l || (l === 'zh') === chinese()) return; prefs.set('lang', l); tell(); });
