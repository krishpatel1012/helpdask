package com.ticketman.e2e.tests;

import com.ticketman.e2e.pages.TicketPage;
import com.ticketman.e2e.support.Api;
import com.ticketman.e2e.support.BaseTest;
import com.ticketman.e2e.support.Config.Account;
import io.qameta.allure.Description;
import io.qameta.allure.Epic;
import io.qameta.allure.Feature;
import io.qameta.allure.Owner;
import io.qameta.allure.Severity;
import io.qameta.allure.SeverityLevel;
import io.qameta.allure.Story;
import org.testng.annotations.Test;

@Epic("Replies and AI")
public class ReplyAndAiTests extends BaseTest {
  private static final String DRAFT = "we check course page";
  private static final String POLISHED =
      "Hello Riya,\n\nWe are checking your course page.\n\nBest regards,\nSupport";

  @Test(
      priority = 1,
      description = "TC_RPL_01 A reply is in the thread with my name, also after a reload")
  @Owner("agent")
  @Feature("Reply")
  @Story("Send a reply")
  @Severity(SeverityLevel.CRITICAL)
  @Description("The reply is saved with the name of who wrote it.")
  public void sendReply() {
    String reply = "Hi Riya, please try another browser.";
    Api.Ticket created = api.createTicket("Please reply");
    Account me = signInAs(role);
    ticket.open(created);
    ticket.writeReply(reply);
    ticket.sendReply();
    ticket.checkOnlyReply(reply);
    ticket.checkReplyAuthor(me.name());
    steps.reload();
    ticket.checkOnlyReply(reply);
    ticket.checkReplyAuthor(me.name());
  }

  @Test(
      priority = 2,
      description = "TC_RPL_02 An empty reply can't be sent and shows Write a reply.")
  @Owner("admin")
  @Feature("Reply")
  @Story("Empty reply")
  @Severity(SeverityLevel.NORMAL)
  @Description("Send reply is disabled while the box is empty. The message shows when a draft is cleared after using Polish.")
  public void emptyReplyIsRefused() {
    Api.Ticket created = api.createTicket("Empty reply");
    signInAs(role);
    ticket.fakeAi(created, "", POLISHED);
    ticket.open(created);
    ticket.checkCannotSend();

    // The box is only checked once the form was used: Polish does that without saving.
    ticket.writeReply(DRAFT);
    ticket.polishReply(POLISHED);
    ticket.clearReply();
    ticket.checkAlert("Write a reply.");
    ticket.checkCannotSend();
    ticket.checkNoReplies();
  }

  @Test(
      priority = 3,
      description = "TC_RPL_03 Polish fills the reply box and saves nothing until Send")
  @Owner("agent")
  @Feature("Polish")
  @Story("Polished draft")
  @Severity(SeverityLevel.CRITICAL)
  @Description("The polished text (faked) is only a draft: a reload loses it, Send reply saves it.")
  public void polishThenSend() {
    Api.Ticket created = api.createTicket("Polish my reply");
    signInAs(role);
    ticket.fakeAi(created, "", POLISHED);
    ticket.open(created);
    ticket.writeReply(DRAFT);
    ticket.polishReply(POLISHED);
    steps.reload();
    ticket.checkNoReplies();
    ticket.checkReplyBox("");

    ticket.writeReply(DRAFT);
    ticket.polishReply(POLISHED);
    ticket.sendReply();
    ticket.checkOnlyReply("We are checking your course page.");
  }

  @Test(
      priority = 4,
      description = "TC_RPL_04 Polish shows a message when the AI is busy")
  @Owner("admin")
  @Feature("Polish")
  @Story("AI is busy")
  @Severity(SeverityLevel.NORMAL)
  @Description("With a 503 (faked) the draft stays in the box and can still be sent.")
  public void polishWhenBusy() {
    Api.Ticket created = api.createTicket("Polish while busy");
    signInAs(role);
    ticket.fakeBusyAi(created);
    ticket.open(created);
    ticket.writeReply(DRAFT);
    ticket.clickPolish();
    ticket.checkAlert(
        "The AI is busy right now. Try again in a minute, or send your reply as it is.");
    ticket.checkReplyBox(DRAFT);
  }

  @Test(
      priority = 5,
      description = "TC_RPL_05 Summarize shows the Summary card")
  @Owner("agent")
  @Feature("Summarize")
  @Story("Summary")
  @Severity(SeverityLevel.NORMAL)
  @Description("The summary (faked) is shown under the email.")
  public void summarize() {
    String summary = "The student sees a blank course page.";
    Api.Ticket created = api.createTicket("Summarize me");
    signInAs(role);
    ticket.fakeAi(created, summary, "");
    ticket.open(created);
    ticket.summarize();
    ticket.checkSummary(summary);
  }

  @Test(
      priority = 6,
      description = "TC_RPL_06 Summarize shows a message when the AI is busy")
  @Owner("admin")
  @Feature("Summarize")
  @Story("AI is busy")
  @Severity(SeverityLevel.NORMAL)
  @Description("With a 503 (faked) the page says to try again in a minute.")
  public void summarizeWhenBusy() {
    Api.Ticket created = api.createTicket("Summarize while busy");
    signInAs(role);
    ticket.fakeBusyAi(created);
    ticket.open(created);
    ticket.summarize();
    ticket.checkAlert(TicketPage.AI_BUSY);
  }
}
