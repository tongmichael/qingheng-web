import { createApp } from './app'
import { z } from 'zod'
async function start() {
  const port = z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .parse(process.env.PORT ?? 18930)
  const app = await createApp()
  await app.listen(port, process.env.HOST || '127.0.0.1')
  console.log('青衡 ' + (await app.getUrl()) + '/')
}
void start()
