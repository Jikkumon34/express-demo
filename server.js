const express = require("express");
const path = require("path");

const pagesRouter = require("./routes/pages");

const app = express();
const PORT = process.env.PORT || 3000;

app.set("views", path.join(__dirname, "views"));
app.set("view engine", "hbs");
app.use("/", pagesRouter);

app.use((req, res) => {
  res.status(404).render("404", {
    title: "Page Not Found",
    page: ""
  });
});

app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});
