import express from "express";
import cors from "cors";
import JWT from "jsonwebtoken";
import mongoose, { model, Schema } from "mongoose";
import { Server } from "socket.io";

const app = express();
const port = 3000;

// Connect to MongoDB
await mongoose.connect("mongodb://127.0.0.1:27017/chatapp");

console.log("MongoDB Connected Successfully!");

// User Model
const User = model(
  "User",
  new Schema({
    email: String,
    password: String,
    userName: String,
  }),
);

app.use(cors());
app.use(express.json());

// Register
app.post("/register", async (req, res) => {
  const { email, password, userName } = req.body;

  await User.create({ email, password, userName });

  return res.status(201).json({
    success: true,
    message: "User Created Account Successfully!",
  });
});

// Login
app.post("/login", async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email, password });

  if (!user) {
    return res.status(404).json({
      success: false,
      message: "Invalid email or password",
    });
  }

  const access_token = JWT.sign({ id: user._id }, "secret");

  return res.status(200).json({
    success: true,
    message: "User Login Successfully!",
    data: {
      userName: user.userName,
      access_token,
    },
  });
});

// Home Route
app.get("/", (req, res) => {
  return res.send("Hello Everybody!");
});

const server = app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});

const io = new Server(server, { cors: { origin: "*" } });

io.use(async (socket, next) => {
  const token = socket.handshake.auth.token;

  if (!token) {
    return next(new Error("Token Is Required"));
  }
  const { id } = JWT.verify(token, "secret");
  const user = await User.findById(id);
  if (!user) {
    return next(new Error("User Not Found"));
  }
  socket.username = user.userName;
  socket.userId = user.id;
  socket.id = user.id;
  next();
});

io.on("connection", (socket) => {
  console.log({ user_name: socket.username, user_id: socket.userId });
  console.log(
    "New Client Connection Successfully! \n socketId Is: ",
    socket.id,
  );

  const current_socketer = io.of("/").sockets;

  const users = [];
  for (const [id, socket] of current_socketer) {
    users.push({
      socketId: id,
      username: socket.username,
    });
  }

  // send fol all clients satatus of users
  io.emit("users", users);

  // send fol all clients satatus of userConnecting
  socket.broadcast.emit("user_connected", {
    userId: socket.id,
    username: socket.username,
  });

  socket.on("disconnect", () => {
    // notify all user's that this client is offline
    socket.broadcast.emit("user_disconnected", {
      userId: socket.id,
      username: socket.username,
    });
  });

  socket.on("private-message", ({ message, to }) => {
    socket.to(to).emit("private-message", { message, from: socket.username });
  });
});
