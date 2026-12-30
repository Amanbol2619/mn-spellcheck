// Санах ойн хязгаар: үнэгүй сервер 512 МБ. "node server.js" гэж шууд асаасан ч хязгаартай дахин эхэлнэ
const FLAGS = ['--max-old-space-size=256', '--max-semi-space-size=8']
if (process.env.RENDER && process.execve && !process.execArgv.includes(FLAGS[0])) {
  process.execve(process.execPath, [process.execPath, ...FLAGS, ...process.argv.slice(1)], process.env)
}
