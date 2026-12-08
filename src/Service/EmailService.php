<?php

namespace App\Service;

use App\Entity\Booking;
use App\Entity\User;
use Symfony\Bridge\Twig\Mime\TemplatedEmail;
use Symfony\Component\Mailer\MailerInterface;
use Symfony\Component\Mime\Address;

class EmailService
{
    private MailerInterface $mailer;
    // Remplace par l'adresse que tu as validée sur Brevo à l'Étape 1
    private string $senderEmail = 'simvangeel@gmail.com';
    private string $senderName = 'Chalet Gérardmer';

    public function __construct(MailerInterface $mailer)
    {
        $this->mailer = $mailer;
    }

    // 1. L'email de confirmation de Réservation
    public function sendBookingConfirmation(User $user, Booking $booking, float $totalPrice, array $floorsNames, string $pdfContent): void
    {
        $email = (new TemplatedEmail())
            ->from(new Address($this->senderEmail, $this->senderName))
            ->to($user->getEmail()) // L'adresse du VRAI client (Nathalie)
            ->subject('Confirmation de votre séjour !')
            ->htmlTemplate('email/reservation_confirmation.html.twig')
            ->context([
                'user' => $user,
                'booking' => $booking,
                'totalPrice' => $totalPrice,
                'floors_names' => $floorsNames,
            ])

        ->attach($pdfContent, 'Contrat_Location_Chalet_Gerardmer.pdf', 'application/pdf');

        $this->mailer->send($email);
    }

    public function sendRegistrationConfirmation(\App\Entity\User $user): void
    {
        // On construit le lien cliquable qui pointe vers la route qu'on vient de créer
        // On utilise l'URL complète de ton serveur Symfony local
        $verificationUrl = 'http://127.0.0.1:8000/api/verifier-email/' . $user->getVerificationToken();

        // Construction de l'email (à adapter selon si tu utilises Brevo ou le Mailer normal)
        $email = (new \Symfony\Bridge\Twig\Mime\TemplatedEmail())
            ->from(new \Symfony\Component\Mime\Address('simvangeel@gmail.com', 'Chalet Gérardmer'))
            ->to($user->getEmail())
            ->subject('Confirmez votre adresse email')
            ->htmlTemplate('email/registration_confirmation.html.twig')
            ->context([
                'user' => $user,
                'verificationUrl' => $verificationUrl,
            ]);

        $this->mailer->send($email);
    }

    public function sendEmailChangeConfirmation(\App\Entity\User $user): void
    {
        // On réutilise exactement la même route de vérification !
        $verificationUrl = 'http://127.0.0.1:8000/api/verifier-email/' . $user->getVerificationToken();

        $email = (new \Symfony\Bridge\Twig\Mime\TemplatedEmail())
            ->from(new \Symfony\Component\Mime\Address('simvangeel@gmail.com', 'Chalet Gérardmer')) // Garde ton adresse de test
            ->to($user->getEmail())
            ->subject('Confirmation de votre nouvelle adresse email')
            ->htmlTemplate('email/email_change_confirmation.html.twig')
            ->context([
                'user' => $user,
                'verificationUrl' => $verificationUrl,
            ]);

        $this->mailer->send($email);
    }

    public function sendPasswordResetEmail(\App\Entity\User $user): void
    {
        // Ce lien pointe vers ta page Vue.js (Front-end)
        $resetUrl = 'http://127.0.0.1:8000/nouveau-mot-de-passe?token=' . $user->getResetToken();

        $email = (new \Symfony\Bridge\Twig\Mime\TemplatedEmail())
            ->from(new \Symfony\Component\Mime\Address('simvangeel@gmail.com', 'Chalet Gérardmer'))
            ->to($user->getEmail())
            ->subject('Réinitialisation de votre mot de passe')
            ->htmlTemplate('email/password_reset.html.twig')
            ->context([
                'user' => $user,
                'resetUrl' => $resetUrl,
            ]);

        $this->mailer->send($email);
    }

    public function sendCancellationEmail(\App\Entity\User $user, \App\Entity\Booking $booking, string $reason): void
    {
        $email = (new \Symfony\Bridge\Twig\Mime\TemplatedEmail())
            ->from(new \Symfony\Component\Mime\Address('simvangeel@gmail.com', 'Chalet Gérardmer'))
            ->to($user->getEmail())
            ->subject('Annulation de votre réservation')
            ->htmlTemplate('email/booking_cancellation.html.twig')
            ->context([
                'user' => $user,
                'booking' => $booking,
                'reason' => $reason,
            ]);

        $this->mailer->send($email);
    }
}
