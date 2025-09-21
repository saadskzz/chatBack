const express = require("express");
const { checkRole, checkToken, deleteToken } = require('../middlewares/middleware');
const { getMessages, getUsersForSidebar, sendMessage } = require("../controllers/messageController.js");

const messageRoute = express.Router();

messageRoute.get("/users", checkToken, getUsersForSidebar);
messageRoute.get("/:id", checkToken, getMessages);

messageRoute.post("/send/:id", checkToken, sendMessage);

module.exports = messageRoute