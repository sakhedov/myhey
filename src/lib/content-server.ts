import { getActor, getAdminClient, isAdmin, requireRole, type Actor } from "@/lib/server-actor";
import { courses, events as demoEvents, teacherIdForAccount } from "@/lib/demo-data";

type Audience = "all" | "students" | "teachers";
type Row = Record<string, unknown>;

const BUCKET = "lesson-materials";
const groups = [
  { id: "g1", name: "1B" },
  { id: "g2", name: "1C" },
  { id: "g3", name: "2A" },
];
const fileTypes: Record<string, string[]> = {
  pdf: ["application/pdf"],
  doc: ["application/msword", "application/octet-stream"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/octet-stream"],
  ppt: ["application/vnd.ms-powerpoint", "application/octet-stream"],
  pptx: ["application/vnd.openxmlformats-officedocument.presentationml.presentation", "application/octet-stream"],
  mp4: ["video/mp4", "application/octet-stream"],
};
const UUID = /^[0-9a-f-]{36}$/i;

function json(data: unknown, status = 200) {
  return Response.json(data, { status });
}

function errorResponse(error: unknown) {
  if (error instanceof Response) return error;
  console.error(error);
  return json({ error: "The request could not be completed." }, 500);
}

async function readBody(request: Request): Promise<Row> {
  let value: unknown;
  try {
    value = await request.json();
  } catch {
    throw new Response("Invalid JSON body.", { status: 400 });
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Response("Invalid request body.", { status: 400 });
  }
  return value as Row;
}

function text(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function dateOnly(value: unknown) {
  return typeof value === "string" ? value.slice(0, 10) : "";
}

function isoDate(value: unknown) {
  if (typeof value === "string") return new Date(value).toISOString();
  return new Date().toISOString();
}

function contentItem(row: Row) {
  return {
    id: String(row["id"]),
    type: String(row["content_type"]),
    title: String(row["title"]),
    body: String(row["body"]),
    date: dateOnly(row["event_date"]) || dateOnly(row["created_at"]),
    place: typeof row["place"] === "string" ? row["place"] : "",
    author: typeof row["author_name"] === "string" ? row["author_name"] : "",
    category: typeof row["category"] === "string" ? row["category"] : "university",
    important: Boolean(row["important"]),
    audience: String(row["audience"] ?? "all"),
    createdAt: isoDate(row["created_at"]),
  };
}

function materialItem(row: Row, downloadUrl: string) {
  const size = Number(row["size_bytes"] ?? 0);
  const kind = String(row["file_name"]).split(".").pop()?.toLowerCase() ?? "pdf";
  return {
    id: String(row["id"]),
    courseId: String(row["course_id"]),
    courseName: String(row["course_name"]),
    groupId: String(row["group_id"]),
    groupName: String(row["group_name"]),
    title: String(row["title"]),
    description: typeof row["description"] === "string" ? row["description"] : "",
    fileName: String(row["file_name"]),
    kind: kind === "doc" ? "docx" : kind === "ppt" ? "pptx" : kind === "mp4" ? "video" : kind,
    size: size > 0 ? `${(size / (1024 * 1024)).toFixed(1)} MB` : "—",
    sizeBytes: size,
    uploadedAt: isoDate(row["created_at"]),
    downloadUrl,
  };
}

// Rows are already filtered by RLS for this caller, so signing them is safe.
async function withDownloadUrls(rows: Row[]) {
  if (!rows.length) return [];
  const admin = await getAdminClient();
  return Promise.all(
    rows.map(async (row) => {
      const { data } = await admin.storage
        .from(BUCKET)
        .createSignedUrl(String(row["object_path"]), 3600, { download: String(row["file_name"]) });
      return materialItem(row, data?.signedUrl ?? "");
    }),
  );
}

const POST_COLUMNS = "id, content_type, title, body, category, important, event_date, place, audience, author_name, created_at";
const MATERIAL_COLUMNS = "id, course_id, course_name, group_id, group_name, title, description, file_name, content_type, size_bytes, object_path, created_at";

async function getContent(request: Request) {
  const actor = await getActor(request);
  const db = actor.supabase;
  const url = new URL(request.url);
  const type = url.searchParams.get("type") ?? "";

  if (type === "search") {
    const raw = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
    // Strip PostgREST filter metacharacters so the value is a safe ilike pattern.
    const cleaned = raw.replace(/[%_\\,"().*]/g, " ").replace(/\s+/g, " ").trim();
    if (cleaned.length < 2) return json({ items: [] });
    const pattern = `%${cleaned}%`;

    const { data: posts, error } = await db
      .from("content_posts")
      .select(POST_COLUMNS)
      .or(`title.ilike.${pattern},body.ilike.${pattern}`)
      .order("created_at", { ascending: false })
      .limit(8);
    if (error) throw error;

    let matQuery = db
      .from("lesson_materials")
      .select("id, title, course_name")
      .or(`title.ilike.${pattern},description.ilike.${pattern},file_name.ilike.${pattern}`)
      .order("created_at", { ascending: false })
      .limit(8);
    if (actor.role === "student") matQuery = matQuery.eq("group_name", actor.groupName ?? "1B");
    else if (!isAdmin(actor)) matQuery = matQuery.eq("uploader_id", actor.id);
    const { data: mats, error: matError } = await matQuery;
    if (matError) throw matError;

    const items = [
      ...(posts as Row[]).map((row) => {
        const item = contentItem(row);
        return {
          id: item.id,
          kind: item.type,
          title: item.title,
          hint: item.body.slice(0, 80),
          to: item.type === "event" ? "/events" : "/announcements",
        };
      }),
      ...(mats ?? []).map((row) => ({
        id: String(row.id),
        kind: "material",
        title: String(row.title),
        hint: String(row.course_name),
        to: "/materials",
      })),
    ];
    return json({ items });
  }

  if (type === "announcements" || type === "events") {
    const contentType = type === "events" ? "event" : "announcement";
    const { data, error } = await db.from("content_posts").select(POST_COLUMNS).eq("content_type", contentType).order("created_at", { ascending: false });
    if (error) throw error;
    const items = (data as Row[]).map(contentItem);
    if (type === "events") {
      const { data: regs } = await db.from("event_registrations").select("event_id").eq("user_id", actor.id);
      return json({ items, registeredEventIds: (regs ?? []).map((r) => r.event_id) });
    }
    return json({ items });
  }

  if (type === "admin-content") {
    requireRole(actor, ["admin", "superadmin"]);
    const { data, error } = await db.from("content_posts").select(POST_COLUMNS).order("created_at", { ascending: false }).limit(50);
    if (error) throw error;
    return json({ items: (data as Row[]).map(contentItem) });
  }

  if (type === "notifications") {
    const { data, error } = await db
      .from("user_notifications")
      .select("id, kind, text, href, is_read, created_at")
      .eq("recipient_user_id", actor.id)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return json({
      items: data.map((row) => ({
        id: row.id,
        kind: row.kind,
        text: row.text,
        href: row.href,
        read: row.is_read,
        createdAt: isoDate(row.created_at),
        time: new Date(row.created_at).toLocaleString(),
      })),
    });
  }

  if (type === "materials" || type === "teacher-materials") {
    if (type === "materials") requireRole(actor, ["student"]);
    else requireRole(actor, ["teacher", "admin", "superadmin"]);
    let query = db.from("lesson_materials").select(MATERIAL_COLUMNS).order("created_at", { ascending: false });
    if (type === "materials") query = query.eq("group_name", actor.groupName ?? "1B");
    else if (!isAdmin(actor)) query = query.eq("uploader_id", actor.id);
    const { data, error } = await query;
    if (error) throw error;
    return json({ items: await withDownloadUrls(data as Row[]) });
  }

  return json({ error: "Unknown content type." }, 400);
}

function validAudience(value: unknown): value is Audience {
  return value === "all" || value === "students" || value === "teachers";
}

function validDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime())
    && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

// Everyone's primary role and group, used to fan out notifications.
async function listRecipients() {
  const admin = await getAdminClient();
  const [{ data: profiles }, { data: roles }] = await Promise.all([
    admin.from("profiles").select("user_id, group_name"),
    admin.from("user_roles").select("user_id, role"),
  ]);
  const rank = ["superadmin", "admin", "teacher", "student"];
  const roleOf = new Map<string, string>();
  for (const r of roles ?? []) {
    const current = roleOf.get(r.user_id);
    if (!current || rank.indexOf(r.role) < rank.indexOf(current)) roleOf.set(r.user_id, r.role);
  }
  return {
    admin,
    users: (profiles ?? []).map((p) => ({ id: p.user_id, group: p.group_name ?? "1B", role: roleOf.get(p.user_id) ?? "student" })),
  };
}

async function publishContent(actor: Actor, body: Row) {
  requireRole(actor, ["admin", "superadmin"]);
  const type = body["type"];
  if (type !== "announcement" && type !== "event" && type !== "notification") {
    return json({ error: "Choose an announcement, notification, or event." }, 400);
  }
  const title = text(body["title"], 160);
  const message = text(body["body"], 5000);
  const audience = body["audience"] ?? "all";
  if (title.length < 2 || !message) return json({ error: "Enter a title and message." }, 400);
  if (!validAudience(audience)) return json({ error: "Choose a valid audience." }, 400);

  const category = body["category"];
  const categories = ["university", "faculty", "department", "group", "emergency", "event"];
  if (type === "announcement" && !categories.includes(String(category))) {
    return json({ error: "Choose a valid announcement category." }, 400);
  }

  const eventDate = type === "event" ? text(body["date"], 10) : "";
  const place = type === "event" ? text(body["place"], 200) : "";
  if (type === "event" && (!validDate(eventDate) || !place)) {
    return json({ error: "Enter a valid event date and location." }, 400);
  }

  const { data: inserted, error } = await actor.supabase
    .from("content_posts")
    .insert({
      content_type: type,
      title,
      body: message,
      category: type === "announcement" ? String(category) : type,
      important: Boolean(body["important"]),
      event_date: eventDate || null,
      place: place || null,
      audience,
      author_id: actor.id,
      author_name: actor.name,
    })
    .select(POST_COLUMNS)
    .single();
  if (error) throw error;

  const { admin, users } = await listRecipients();
  const recipients = users.filter((u) =>
    audience === "all" || (audience === "students" && u.role === "student") || (audience === "teachers" && u.role === "teacher"),
  );
  if (recipients.length) {
    const notificationText = `${title}: ${message}`.slice(0, 600);
    await admin.from("user_notifications").insert(
      recipients.map((u) => ({
        recipient_user_id: u.id,
        kind: type === "event" ? "event" : "announcement",
        text: notificationText,
        href: type === "event" ? "/events" : "/announcements",
        source_id: inserted.id,
      })),
    );
  }
  return json({ item: contentItem(inserted as Row), recipientCount: recipients.length }, 201);
}

function validateCourse(actor: Actor, courseId: string) {
  const course = courses.find((item) => item.id === courseId);
  if (!course) return null;
  if (actor.role === "teacher" && course.teacherId !== teacherIdForAccount(actor.email, actor.id)) return null;
  return course;
}

async function requestUpload(actor: Actor, body: Row) {
  requireRole(actor, ["teacher", "admin", "superadmin"]);
  const fileName = text(body["name"], 200);
  const contentType = text(body["contentType"], 120) || "application/octet-stream";
  const size = Number(body["size"]);
  const courseId = text(body["courseId"], 30);
  const course = validateCourse(actor, courseId);
  if (!course) return json({ error: "You cannot upload material for this course." }, 403);
  if (!fileName || !Number.isSafeInteger(size) || size < 1 || size > 10 * 1024 * 1024) {
    return json({ error: "Choose a file smaller than 10 MB." }, 400);
  }
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (!fileTypes[extension] || (contentType !== "application/octet-stream" && !fileTypes[extension]?.includes(contentType))) {
    return json({ error: "Use PDF, DOC, DOCX, PPT, PPTX, or MP4 files." }, 400);
  }

  const admin = await getAdminClient();
  const objectPath = `${actor.id}/${crypto.randomUUID()}.${extension}`;
  const { data: signed, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(objectPath);
  if (error || !signed) throw error ?? new Error("Upload URL failed");

  const { data: upload, error: insertError } = await admin
    .from("lesson_material_uploads")
    .insert({
      owner_id: actor.id,
      object_path: objectPath,
      file_name: fileName,
      content_type: contentType,
      size_bytes: size,
      expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    })
    .select("id")
    .single();
  if (insertError) throw insertError;
  return json({ uploadId: upload.id, uploadURL: signed.signedUrl, objectPath });
}

async function createMaterial(actor: Actor, body: Row) {
  requireRole(actor, ["teacher", "admin", "superadmin"]);
  const title = text(body["title"], 160);
  const description = text(body["description"], 1000);
  const courseId = text(body["courseId"], 30);
  const groupId = text(body["groupId"], 12);
  const uploadId = text(body["uploadId"], 36);
  const course = validateCourse(actor, courseId);
  const groupInfo = groups.find((item) => item.id === groupId);
  if (!course) return json({ error: "You cannot publish material for this course." }, 403);
  if (title.length < 2 || !groupInfo || !UUID.test(uploadId)) {
    return json({ error: "Enter a title and choose a valid group and upload." }, 400);
  }

  const admin = await getAdminClient();
  const { data: upload } = await admin
    .from("lesson_material_uploads")
    .select("id, object_path, file_name, content_type, size_bytes")
    .eq("id", uploadId)
    .eq("owner_id", actor.id)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (!upload) return json({ error: "The upload expired. Please upload the file again." }, 400);

  const folder = upload.object_path.split("/").slice(0, -1).join("/");
  const name = upload.object_path.split("/").pop()!;
  const { data: listed } = await admin.storage.from(BUCKET).list(folder, { search: name });
  const stored = listed?.find((f) => f.name === name);
  if (!stored || Number(stored.metadata?.["size"] ?? 0) !== Number(upload.size_bytes)) {
    return json({ error: "The uploaded file could not be verified." }, 400);
  }

  const { data: inserted, error } = await admin
    .from("lesson_materials")
    .insert({
      course_id: course.id,
      course_name: course.name,
      group_id: groupId,
      group_name: groupInfo.name,
      title,
      description: description || null,
      file_name: upload.file_name,
      content_type: upload.content_type,
      size_bytes: upload.size_bytes,
      object_path: upload.object_path,
      uploader_id: actor.id,
    })
    .select(MATERIAL_COLUMNS)
    .single();
  if (error) throw error;

  const { users } = await listRecipients();
  const recipients = users.filter((u) => u.role === "student" && u.group === groupInfo.name);
  if (recipients.length) {
    await admin.from("user_notifications").insert(
      recipients.map((u) => ({
        recipient_user_id: u.id,
        kind: "material",
        text: `New lesson material: ${title} (${course.name})`,
        href: "/materials",
        source_id: inserted.id,
      })),
    );
  }
  await admin.from("lesson_material_uploads").delete().eq("id", uploadId);
  const [item] = await withDownloadUrls([inserted as Row]);
  return json({ item }, 201);
}

async function postContent(request: Request) {
  const actor = await getActor(request);
  const body = await readBody(request);
  const action = body["action"];
  if (action === "publish") return publishContent(actor, body);
  if (action === "request-upload") return requestUpload(actor, body);
  if (action === "create-material") return createMaterial(actor, body);
  if (action === "register-event") {
    const eventId = text(body["eventId"], 64);
    if (!eventId) return json({ error: "Choose an event." }, 400);
    let exists = demoEvents.some((event) => event.id === eventId);
    if (!exists && UUID.test(eventId)) {
      const { data } = await actor.supabase.from("content_posts").select("id").eq("id", eventId).eq("content_type", "event").maybeSingle();
      exists = Boolean(data);
    }
    if (!exists) return json({ error: "Event not found." }, 404);
    const { error } = await actor.supabase
      .from("event_registrations")
      .upsert({ event_id: eventId, user_id: actor.id }, { onConflict: "event_id,user_id", ignoreDuplicates: true });
    if (error) throw error;
    return json({ registered: true });
  }
  return json({ error: "Unknown action." }, 400);
}

async function patchContent(request: Request) {
  const actor = await getActor(request);
  const body = await readBody(request);
  const notificationId = text(body["notificationId"], 36);
  let query = actor.supabase.from("user_notifications").update({ is_read: true }, { count: "exact" }).eq("recipient_user_id", actor.id);
  if (body["markAll"] === true) query = query.eq("is_read", false);
  else if (UUID.test(notificationId)) query = query.eq("id", notificationId);
  else return json({ error: "Invalid notification." }, 400);
  const { count, error } = await query;
  if (error) throw error;
  return json({ updated: count ?? 0 });
}

async function deleteContent(request: Request) {
  const actor = await getActor(request);
  const url = new URL(request.url);
  const contentId = url.searchParams.get("id") ?? "";
  const materialId = url.searchParams.get("materialId") ?? "";

  if (contentId) {
    requireRole(actor, ["admin", "superadmin"]);
    if (!UUID.test(contentId)) return json({ error: "Invalid content." }, 400);
    const admin = await getAdminClient();
    await admin.from("user_notifications").delete().eq("source_id", contentId);
    await admin.from("event_registrations").delete().eq("event_id", contentId);
    await admin.from("content_posts").delete().eq("id", contentId);
    return json({ deleted: true });
  }

  if (materialId) {
    if (!UUID.test(materialId)) return json({ error: "Invalid material." }, 400);
    const { data: row } = await actor.supabase.from("lesson_materials").select("id, object_path, uploader_id").eq("id", materialId).maybeSingle();
    if (!row) return json({ error: "Material not found." }, 404);
    const canDelete = isAdmin(actor) || (actor.role === "teacher" && row.uploader_id === actor.id);
    if (!canDelete) return json({ error: "You cannot delete this material." }, 403);
    const admin = await getAdminClient();
    await admin.storage.from(BUCKET).remove([row.object_path]);
    await admin.from("user_notifications").delete().eq("source_id", materialId);
    await admin.from("lesson_materials").delete().eq("id", materialId);
    return json({ deleted: true });
  }

  return json({ error: "Choose content to delete." }, 400);
}

export const contentHandlers = {
  GET: async (request: Request) => getContent(request).catch(errorResponse),
  POST: async (request: Request) => postContent(request).catch(errorResponse),
  PATCH: async (request: Request) => patchContent(request).catch(errorResponse),
  DELETE: async (request: Request) => deleteContent(request).catch(errorResponse),
};
