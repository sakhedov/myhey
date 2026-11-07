import { createFileRoute } from "@tanstack/react-router";
import { getActor, getAdminClient, requireRole } from "@/lib/server-actor";

const PROFILE_COLUMNS =
  "user_id, student_code, phone, university, faculty, department, program, group_name, year, avatar_url, bio";

type ProfileRow = {
  user_id: string;
  student_code: string | null;
  phone: string | null;
  university: string | null;
  faculty: string | null;
  department: string | null;
  program: string | null;
  group_name: string | null;
  year: string | null;
  avatar_url: string | null;
  bio: string | null;
};

// Keep the original API shape (camelCase keys) so screens work unchanged.
function toApi(row: ProfileRow | null, role: string) {
  if (!row) return null;
  return {
    userId: row.user_id,
    role,
    studentCode: row.student_code,
    phone: row.phone,
    university: row.university,
    faculty: row.faculty,
    department: row.department,
    program: row.program,
    groupName: row.group_name,
    year: row.year,
    avatarUrl: row.avatar_url,
    bio: row.bio,
  };
}

function fail(error: unknown, message: string) {
  if (error instanceof Response) return error;
  console.error(error);
  return Response.json({ error: message }, { status: 500 });
}

export const Route = createFileRoute("/api/profile")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const actor = await getActor(request);
          if (new URL(request.url).searchParams.get("view") === "admin-users") {
            requireRole(actor, ["admin", "superadmin"]);
            const [{ data: profiles, error }, { data: roles }] = await Promise.all([
              actor.supabase.from("profiles").select("user_id, name, email, group_name, created_at").order("created_at", { ascending: false }),
              actor.supabase.from("user_roles").select("user_id, role"),
            ]);
            if (error) throw error;
            const rank = ["superadmin", "admin", "teacher", "student"];
            const roleOf = new Map<string, string>();
            for (const r of roles ?? []) {
              const cur = roleOf.get(r.user_id);
              if (!cur || rank.indexOf(r.role) < rank.indexOf(cur)) roleOf.set(r.user_id, r.role);
            }
            return Response.json({
              users: profiles.map((p) => ({
                id: p.user_id,
                name: p.name,
                email: p.email,
                role: roleOf.get(p.user_id) ?? "student",
                groupName: p.group_name,
              })),
            });
          }

          const { data, error } = await actor.supabase.from("profiles").select(PROFILE_COLUMNS).eq("user_id", actor.id).maybeSingle();
          if (error) throw error;
          return Response.json(toApi(data, actor.role) ?? { role: actor.role });
        } catch (error) {
          return fail(error, "Unable to load profile");
        }
      },
      POST: async ({ request }) => {
        try {
          const actor = await getActor(request);
          requireRole(actor, ["admin", "superadmin"]);

          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return Response.json({ error: "Invalid request body." }, { status: 400 });
          }
          if (!body || typeof body !== "object" || Array.isArray(body)) {
            return Response.json({ error: "Invalid request body." }, { status: 400 });
          }

          const input = body as Record<string, unknown>;
          const name = typeof input["name"] === "string" ? input["name"].trim() : "";
          const email = typeof input["email"] === "string" ? input["email"].trim().toLowerCase() : "";
          const password = typeof input["password"] === "string" ? input["password"] : "";
          const role = input["role"];
          const validRoles = ["student", "teacher", "admin"] as const;

          if (name.length < 2 || name.length > 100) {
            return Response.json({ error: "Enter a name between 2 and 100 characters." }, { status: 400 });
          }
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return Response.json({ error: "Enter a valid email address." }, { status: 400 });
          }
          if (password.length < 8 || password.length > 128) {
            return Response.json({ error: "Password must be between 8 and 128 characters." }, { status: 400 });
          }
          if (!validRoles.some((r) => r === role)) {
            return Response.json({ error: "Choose student, teacher, or admin." }, { status: 400 });
          }
          const createdRole = role as (typeof validRoles)[number];

          const admin = await getAdminClient();
          const { data: existing } = await admin.from("profiles").select("user_id").ilike("email", email).maybeSingle();
          if (existing) {
            return Response.json({ error: "An account with this email already exists." }, { status: 409 });
          }

          const { data: created, error } = await admin.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: { name },
          });
          if (error || !created.user) {
            const status = error?.message?.toLowerCase().includes("already") ? 409 : 500;
            return Response.json(
              { error: status === 409 ? "An account with this email already exists." : "Unable to create the account." },
              { status },
            );
          }
          // The signup trigger gives every new account the student role.
          if (createdRole !== "student") {
            await admin.from("user_roles").delete().eq("user_id", created.user.id);
            await admin.from("user_roles").insert({ user_id: created.user.id, role: createdRole });
          }

          return Response.json(
            { user: { id: created.user.id, name, email, role: createdRole, groupName: null } },
            { status: 201 },
          );
        } catch (error) {
          return fail(error, "Unable to create the account.");
        }
      },
      PATCH: async ({ request }) => {
        try {
          const actor = await getActor(request);
          const body = (await request.json()) as Record<string, unknown>;
          const map = {
            phone: "phone",
            university: "university",
            faculty: "faculty",
            department: "department",
            program: "program",
            groupName: "group_name",
            year: "year",
            avatarUrl: "avatar_url",
            bio: "bio",
            name: "name",
          } as const;
          const values: Record<string, string | null> = {};
          for (const [key, column] of Object.entries(map)) {
            const v = body[key];
            if (v === undefined || v === null) continue;
            values[column] = String(v).slice(0, 500);
          }
          const { data, error } = await actor.supabase
            .from("profiles")
            .update({ ...values, updated_at: new Date().toISOString() })
            .eq("user_id", actor.id)
            .select(PROFILE_COLUMNS)
            .single();
          if (error) throw error;
          return Response.json(toApi(data, actor.role));
        } catch (error) {
          return fail(error, "Unable to save profile");
        }
      },
    },
  },
});

export default Route;
