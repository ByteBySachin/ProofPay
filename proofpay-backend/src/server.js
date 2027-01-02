const path = require("path");
const fs = require("fs");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../.env") });
if (fs.existsSync("/etc/secrets/.env")) {
  dotenv.config({ path: "/etc/secrets/.env" });
}
const siblingFrontendEnv = path.resolve(__dirname, "../../proofpay-frontend/.env");
if (!process.env.CLERK_PUBLISHABLE_KEY && fs.existsSync(siblingFrontendEnv)) {
  dotenv.config({ path: siblingFrontendEnv });
}
if (!process.env.CLERK_PUBLISHABLE_KEY && process.env.VITE_CLERK_PUBLISHABLE_KEY) {
  process.env.CLERK_PUBLISHABLE_KEY = process.env.VITE_CLERK_PUBLISHABLE_KEY;
}

const app = require("./app");
const connectDB = require("./config/db");

const PORT = process.env.PORT || 5001;

const startServer = async () => {
  await connectDB();

  app.listen(PORT, () => {
    console.log(`ProofPay server running on port ${PORT}`);
  });
};

startServer();