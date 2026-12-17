# Auth testing (Emergent-managed Google)
Seed a user + session in MongoDB (mongosh, db test_database):
db.users.insertOne({user_id:"user_test2",email:"test.user.2@example.com",name:"New Sailor",handle:null,bio:"",picture:"",created_at:new Date().toISOString()})
db.user_sessions.insertOne({session_token:"test_session_2",user_id:"user_test2",expires_at:new Date(Date.now()+7*864e5),created_at:new Date()})
Browser: add cookie session_token=<token> (domain = preview host, path /, httpOnly, secure, sameSite None) before navigating to /home.
- GET /api/auth/me with Bearer or cookie returns user; without -> 401.
- POST /api/auth/session with fake session_id -> 401.
- POST /api/auth/logout removes session.
Clean up: users email /test\.user\./ and sessions /test_session/ when done (keep test_session_1).
