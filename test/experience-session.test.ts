import {it,expect} from "vitest";
import {createLabSession} from "../lab/experience-native/session";
it("executes a generated native proposal and invalidates it",async()=>{
 const session=await createLabSession();
 const action=session.actions("tour.createLeg")[0];
 expect(action).toBeDefined();
 const payload={__eventId:"leg-1",alias:"#leg",title:"Lab leg",island:"North Island",datesText:"Feb 1–10",startDate:"2027-02-01",endDate:"2027-02-10"};
 await session.execute(action.proposal,payload);
 const model=session.generate("title");
 expect((await session.inspect(model)).evidence.some(e=>e.value==="Lab leg")).toBe(true);
 await expect(session.execute(action.proposal,payload)).rejects.toThrow("stale");
 const next=session.actions("tour.createLeg")[0];
 session.revoke();
 expect(session.actions("all")).toHaveLength(0);
 await expect(session.execute(next.proposal,payload)).rejects.toThrow();
});
