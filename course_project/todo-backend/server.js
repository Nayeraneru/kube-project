const http = require('http')

const port = process.env.PORT || 3001

// In memory for now. If the pod restarts, the list goes back to this.
const todos = ['Learn JavaScript', 'Learn Kubernetes', 'Build the course project']

const sendJson = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(data))
}

// The body arrives in chunks, so we collect them and parse at the end
const readJsonBody = (req) =>
  new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', (chunk) => {
      raw += chunk
    })
    req.on('end', () => {
      try {
        resolve(JSON.parse(raw))
      } catch {
        reject(new Error('Invalid JSON'))
      }
    })
    req.on('error', reject)
  })

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/todos') {
      sendJson(res, 200, todos)
    } else if (req.method === 'POST' && req.url === '/todos') {
      const body = await readJsonBody(req)
      const content = typeof body.content === 'string' ? body.content.trim() : ''

      if (content.length === 0 || content.length > 140) {
        sendJson(res, 400, { error: 'content must be between 1 and 140 characters' })
        return
      }

      todos.push(content)
      console.log(`Added todo: ${content}`)
      sendJson(res, 201, content)
    } else {
      sendJson(res, 404, { error: 'Not found' })
    }
  } catch (err) {
    if (err.message === 'Invalid JSON') {
      sendJson(res, 400, { error: 'Body must be valid JSON' })
      return
    }
    console.error(err)
    sendJson(res, 500, { error: 'Server error' })
  }
})

server.listen(port, () => {
  console.log(`todo-backend started in port ${port}`)
})
