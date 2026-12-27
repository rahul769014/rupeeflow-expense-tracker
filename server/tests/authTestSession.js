// Test fixtures must explicitly authenticate after creating an account.
export async function loginTestUser(agent, email, password, csrfToken) {
  const token = csrfToken || (await agent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
  return agent.post('/api/auth/login').set('X-CSRF-Token', token)
    .send({ email, password }).expect(200);
}
