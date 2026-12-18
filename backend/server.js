const express = require("express");
const app = express();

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