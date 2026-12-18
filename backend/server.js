const express = require("express");
const app = express();
const path = require("path");

// Serve frontend files
app.use(express.static(
    path.join(__dirname, "../frontend")
));

// Default homepage
app.get("/", (req, res) => {
    res.sendFile(
        path.join(__dirname, "../frontend/index.html")
    );
});

// Your middleware
app.use(express.json());

// Your routes
app.use("/api/auth", require("./routes/authRoutes"));

// Local development
if (require.main === module) {
    app.listen(process.env.PORT || 5000, () => {
        console.log("Server running");
    });
}

module.exports = app;