const http = require('http')
const fsp = require('fs/promises')
const path = require('path')

const port = process.env.PORT || 3000
const dir = process.env.IMAGE_DIR || '/usr/src/app/files'
const maxAgeMs = (Number(process.env.IMAGE_MAX_AGE_SECONDS) || 600) * 1000

const imagePath = path.join(dir, 'image.jpg')
const tmpPath = path.join(dir, 'image.tmp')

let refreshing = null

const downloadImage = async () => {
  const response = await fetch('https://picsum.photos/1200')
  if (!response.ok) {
    throw new Error(`Picsum responded with ${response.status}`)
  }
  const buffer = Buffer.from(await response.arrayBuffer())
  await fsp.mkdir(dir, { recursive: true })
  await fsp.writeFile(tmpPath, buffer)
  await fsp.rename(tmpPath, imagePath) // swap in the new file in one step
  console.log('Downloaded a new image')
}

// Never runs two downloads at the same time
const refreshImage = () => {
  if (!refreshing) {
    refreshing = downloadImage()
      .catch((err) => console.error('Image download failed:', err.message))
      .finally(() => {
        refreshing = null
      })
  }
  return refreshing
}

const getImageAge = async () => {
  try {
    const stat = await fsp.stat(imagePath)
    return Date.now() - stat.mtimeMs
  } catch {
    return null // file does not exist
  }
}

const serveImage = async (res) => {
  let age = await getImageAge()

  if (age === null) {
    await refreshImage() // first time: wait for the download
    age = await getImageAge()
    if (age === null) {
      res.writeHead(502, { 'Content-Type': 'text/plain' })
      res.end('Could not get an image\n')
      return
    }
  } else if (age > maxAgeMs) {
    refreshImage() // too old: give the old one now, fetch a new one for next time
  }

  const data = await fsp.readFile(imagePath)
  res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' })
  res.end(data)
}

const html = `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Todo App</title>
  </head>
  <body>
    <h1>Todo App</h1>
    <img src="/image" alt="Random picture" style="max-width: 100%; width: 600px" />

    <div style="margin-top: 1rem">
      <input id="todo-input" type="text" maxlength="140" placeholder="What needs to be done?" size="40" />
      <button id="send-button" type="button">Send</button>
    </div>

    <ul id="todo-list"></ul>

    <script>
      const input = document.getElementById('todo-input')
      const button = document.getElementById('send-button')
      const list = document.getElementById('todo-list')

      const render = (todos) => {
        list.replaceChildren(
          ...todos.map((todo) => {
            const li = document.createElement('li')
            li.textContent = todo
            return li
          })
        )
      }

      const loadTodos = async () => {
        try {
          const res = await fetch('/todos')
          render(await res.json())
        } catch (err) {
          console.error('Could not load todos', err)
        }
      }

      const sendTodo = async () => {
        const content = input.value.trim()
        if (!content) return

        const res = await fetch('/todos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content }),
        })

        if (res.ok) {
          input.value = ''
          await loadTodos()
        }
      }

      button.addEventListener('click', sendTodo)
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') sendTodo()
      })

      loadTodos()
    </script>
  </body>
</html>`

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(html)
    } else if (req.method === 'GET' && req.url === '/image') {
      await serveImage(res)
    }else {
      res.writeHead(404, { 'Content-Type': 'text/plain' })
      res.end('Not found\n')
    }
  } catch (err) {
    console.error(err)
    res.writeHead(500, { 'Content-Type': 'text/plain' })
    res.end('Server error\n')
  }
})

server.listen(port, () => {
  console.log(`Server started in port ${port}`)
})