async function signInOps(page, id, password = "demo") {
  await page.getByRole("textbox", {name: /^Login ID(?: or email address)?$/i}).fill(id);
  await page.getByLabel("Password", {exact:true}).fill(password);
  await page.getByRole("button", {name:/^Sign in(?: to workspace)?$/i}).click();
  await page.locator(".ops-current-user").waitFor();
}

module.exports = {signInOps};
