/**
 * The script a Gmail mailbox runs, in the person's own Google account, to send
 * bank emails to MoneyOS. It reads only mail from the banks named in it, and
 * skips anything with a one-time password before it leaves the mailbox.
 *
 * @module slips
 */
export const mailScript = (url: string, token: string, from: string) => `// Sends what your bank emails you to MoneyOS. Made for you by MoneyOS.
const URL = '${url}';
const KEY = '${token}';
const BANKS = 'hdfcbank OR icicibank OR sbi OR axisbank OR kotak OR idfcfirstbank OR indusind OR yesbank OR federalbank OR famapp OR fampay';
const START = '${from}'; // how far back to go the first time

function sendBankMail() {
  const kept = PropertiesService.getScriptProperties();
  let since = Number(kept.getProperty('since')) || Date.parse(START);
  const until = Math.min(Date.now(), since + 10 * 86400000);
  const s = Math.floor(since / 1000), u = Math.ceil(until / 1000);
  const found = GmailApp.search('from:(' + BANKS + ') after:' + s + ' before:' + u, 0, 200);
  const mail = [].concat.apply([], GmailApp.getMessagesForThreads(found))
    .filter(function (m) { const t = m.getDate().getTime(); return t > since && t <= until && new RegExp(BANKS.replace(/ OR /g, '|'), 'i').test(m.getFrom()); })
    .sort(function (a, b) { return a.getDate() - b.getDate(); });
  for (const m of mail.slice(0, 150)) {
    const text = m.getPlainBody().slice(0, 2500);
    if (!/one.?time.?pass|\\botp\\b/i.test(m.getSubject() + ' ' + text)) {
      const r = UrlFetchApp.fetch(URL, {
        method: 'post', contentType: 'application/json', muteHttpExceptions: true,
        headers: { Authorization: 'Bearer ' + KEY },
        payload: JSON.stringify({ from: m.getFrom(), text: text, at: m.getDate().toISOString() }),
      });
      // Anything but a yes stops here, and the next run starts again from this one.
      if (r.getResponseCode() !== 200) throw new Error('MoneyOS said ' + r.getResponseCode());
    }
    kept.setProperty('since', String(m.getDate().getTime()));
  }
  if (mail.length <= 150) kept.setProperty('since', String(until));
}

function setUp() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sendBankMail').timeBased().everyMinutes(15).create();
  sendBankMail();
}
`;
