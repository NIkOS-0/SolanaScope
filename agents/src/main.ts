import "dotenv/config"

const port = Number(process.env.PORT ?? 8787)

console.log(`SolanaScope agents scaffold ready (port ${port})`)
