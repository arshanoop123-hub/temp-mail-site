import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const MAIL_TM_BASE = "https://api.mail.tm";

interface MailTmDomain {
  id: string;
  domain: string;
  isActive: boolean;
  isPrivate: boolean;
  createdAt: string;
  updatedAt: string;
}

interface MailTmAccount {
  id: string;
  address: string;
  quota: number;
  used: number;
  isDisabled: boolean;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

interface MailTmMessage {
  id: string;
  accountId: string;
  msgid: string;
  from: {
    address: string;
    name: string;
  };
  to: Array<{
    address: string;
    name: string;
  }>;
  subject: string;
  intro: string;
  seen: boolean;
  isDeleted: boolean;
  hasAttachments: boolean;
  size: number;
  downloadUrl: string;
  createdAt: string;
  updatedAt: string;
  text?: string;
  html?: string[];
}

async function fetchMailTmDomains(): Promise<MailTmDomain[]> {
  const response = await fetch(`${MAIL_TM_BASE}/domains`);
  const data = await response.json();
  return data["hydra:member"] || data;
}

async function createMailTmAccount(
  address: string,
  password: string
): Promise<{ account: MailTmAccount; token: string }> {
  const accountRes = await fetch(`${MAIL_TM_BASE}/accounts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ address, password }),
  });

  if (!accountRes.ok) {
    const error = await accountRes.json();
    throw new Error(error.message || "Failed to create account");
  }

  const account = await accountRes.json();

  const tokenRes = await fetch(`${MAIL_TM_BASE}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ address, password }),
  });

  if (!tokenRes.ok) {
    throw new Error("Failed to get token");
  }

  const tokenData = await tokenRes.json();

  return { account, token: tokenData.token };
}

async function getMailTmMessages(token: string): Promise<MailTmMessage[]> {
  const response = await fetch(`${MAIL_TM_BASE}/messages`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    return [];
  }

  const data = await response.json();
  return data["hydra:member"] || data;
}

async function getMailTmMessage(token: string, messageId: string): Promise<MailTmMessage | null> {
  const response = await fetch(`${MAIL_TM_BASE}/messages/${messageId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    return null;
  }

  return response.json();
}

async function deleteMailTmAccount(token: string, accountId: string): Promise<void> {
  await fetch(`${MAIL_TM_BASE}/accounts/${accountId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

function generateRandomString(length: number): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function generatePassword(): string {
  return generateRandomString(16) + "A1!";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseKey);

  const url = new URL(req.url);
  const path = url.pathname;

  try {
    // POST /generate - Create new temp email using mail.tm
    if (req.method === "POST" && path.endsWith("/generate")) {
      try {
        const domains = await fetchMailTmDomains();
        const activeDomain = domains.find(d => d.isActive && !d.isPrivate);

        if (!activeDomain) {
          throw new Error("No active domains available");
        }

        const username = generateRandomString(10);
        const address = `${username}@${activeDomain.domain}`;
        const password = generatePassword();

        const { account, token } = await createMailTmAccount(address, password);

        const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

        const { data, error } = await supabase
          .from("temp_emails")
          .insert({
            email_address: address,
            expires_at: expiresAt.toISOString(),
            mail_tm_id: account.id,
            mail_tm_token: token,
            mail_tm_password: password,
          })
          .select()
          .single();

        if (error) {
          await deleteMailTmAccount(token, account.id);
          throw new Error(error.message);
        }

        const responseData = {
          id: data.id,
          email_address: data.email_address,
          created_at: data.created_at,
          expires_at: data.expires_at,
        };

        return new Response(JSON.stringify(responseData), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to generate email";
        return new Response(JSON.stringify({ error: message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // GET /inbox/:email - Get messages for email
    if (req.method === "GET" && path.includes("/inbox/")) {
      const email = path.split("/inbox/")[1];

      const { data: tempEmail, error: emailError } = await supabase
        .from("temp_emails")
        .select("*")
        .eq("email_address", email)
        .single();

      if (emailError || !tempEmail) {
        return new Response(JSON.stringify({ error: "Email not found or expired" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (new Date(tempEmail.expires_at) < new Date()) {
        if (tempEmail.mail_tm_token && tempEmail.mail_tm_id) {
          await deleteMailTmAccount(tempEmail.mail_tm_token, tempEmail.mail_tm_id);
        }
        await supabase.from("temp_emails").delete().eq("id", tempEmail.id);

        return new Response(
          JSON.stringify({ error: "Email expired", expired: true }),
          {
            status: 410,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      try {
        const mailTmMessages = await getMailTmMessages(tempEmail.mail_tm_token);

        const messages = mailTmMessages.map((msg) => ({
          id: msg.id,
          temp_email_id: tempEmail.id,
          sender: msg.from.name ? `${msg.from.name} <${msg.from.address}>` : msg.from.address,
          subject: msg.subject || "(No Subject)",
          body: msg.text || msg.intro || "",
          received_at: msg.createdAt,
        }));

        const responseData = {
          email: {
            id: tempEmail.id,
            email_address: tempEmail.email_address,
            created_at: tempEmail.created_at,
            expires_at: tempEmail.expires_at,
          },
          messages,
        };

        return new Response(JSON.stringify(responseData), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      } catch (err) {
        return new Response(JSON.stringify({ messages: [] }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // GET /message/:email/:messageId - Get full message content
    if (req.method === "GET" && path.includes("/message/")) {
      const parts = path.split("/message/")[1].split("/");
      const email = parts[0];
      const messageId = parts[1];

      const { data: tempEmail } = await supabase
        .from("temp_emails")
        .select("*")
        .eq("email_address", email)
        .single();

      if (!tempEmail || !tempEmail.mail_tm_token) {
        return new Response(JSON.stringify({ error: "Not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const fullMessage = await getMailTmMessage(tempEmail.mail_tm_token, messageId);

      if (!fullMessage) {
        return new Response(JSON.stringify({ error: "Message not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(
        JSON.stringify({
          id: fullMessage.id,
          sender: fullMessage.from.name
            ? `${fullMessage.from.name} <${fullMessage.from.address}>`
            : fullMessage.from.address,
          subject: fullMessage.subject || "(No Subject)",
          body: fullMessage.text || fullMessage.intro || "",
          html: fullMessage.html,
          received_at: fullMessage.createdAt,
        }),
        {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // DELETE /expire/:email - Force expire an email
    if (req.method === "DELETE" && path.includes("/expire/")) {
      const email = path.split("/expire/")[1];

      const { data: tempEmail } = await supabase
        .from("temp_emails")
        .select("*")
        .eq("email_address", email)
        .single();

      if (tempEmail?.mail_tm_token && tempEmail?.mail_tm_id) {
        await deleteMailTmAccount(tempEmail.mail_tm_token, tempEmail.mail_tm_id);
      }

      await supabase.from("temp_emails").delete().eq("email_address", email);

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // POST /cleanup - Cleanup expired emails
    if (req.method === "POST" && path.endsWith("/cleanup")) {
      const now = new Date().toISOString();

      const { data: expiredEmails } = await supabase
        .from("temp_emails")
        .select("*")
        .lt("expires_at", now);

      if (expiredEmails) {
        for (const email of expiredEmails) {
          if (email.mail_tm_token && email.mail_tm_id) {
            try {
              await deleteMailTmAccount(email.mail_tm_token, email.mail_tm_id);
            } catch {
              // Ignore errors when deleting mail.tm accounts
            }
          }
        }
      }

      await supabase.from("temp_emails").delete().lt("expires_at", now);

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Not found" }), {
      status: 404,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
