"use client";
import {useFormStatus} from "react-dom";

export function TreatmentPlanSubmitButton(){
 const {pending}=useFormStatus();
 return <button className="patient-submit" type="submit" disabled={pending}>
  {pending?"Saving treatment plan…":"Save treatment plan"}
 </button>;
}
