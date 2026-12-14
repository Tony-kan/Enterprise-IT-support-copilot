import { describe, expect, it } from "vitest";

import { currentUserSchema } from "./identity";

const body = {
  id: "0fd00385-8c73-4b1a-8079-e2ed7a92e040",
  username: "kondwani.phiri",
  display_name: "Kondwani Phiri",
  email: "kondwani.phiri@crdg.example",
  department: { id: "5646cca7-7e0b-4da6-a307-a0041756ad47", name: "Information Technology" },
  roles: ["employee", "it_technician"],
};

describe("currentUserSchema", () => {
  it("maps the backend's response to the app's shape", () => {
    expect(currentUserSchema.parse(body)).toEqual({
      id: body.id,
      username: "kondwani.phiri",
      displayName: "Kondwani Phiri",
      email: "kondwani.phiri@crdg.example",
      department: body.department,
      roles: ["employee", "it_technician"],
    });
  });

  it("drops a role this build does not know instead of failing", () => {
    expect(currentUserSchema.parse({ ...body, roles: ["employee", "future_role"] }).roles).toEqual(["employee"]);
  });

  it("accepts a person with no department and no roles", () => {
    const user = currentUserSchema.parse({ ...body, department: null, roles: [] });

    expect(user.department).toBeNull();
    expect(user.roles).toEqual([]);
  });
});
