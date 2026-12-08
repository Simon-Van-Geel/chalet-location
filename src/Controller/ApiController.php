<?php

namespace App\Controller;

use App\Repository\BookingRepository;
use App\Repository\FloorRepository;
use App\Repository\ImageRepository;
use App\Repository\SeasonRepository;
use App\Repository\ContactRepository;
use App\Repository\UserRepository;
use App\Service\EmailService;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;
use App\Entity\Booking;
use App\Entity\BookingItem;
use App\Entity\User;
use App\Entity\Season;
use App\Entity\Review;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpFoundation\Request;
use \DateTime;
use Symfony\Component\Security\Http\Attribute\IsGranted;
use Stripe\Stripe;
use Stripe\Checkout\Session;
use Symfony\Component\Mailer\MailerInterface;
use Symfony\Bridge\Twig\Mime\TemplatedEmail;
use Symfony\Component\Mime\Address;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

#[Route('/api', name: 'api_')]
class ApiController extends AbstractController
{
    #[Route('/calendrier', name: 'calendrier', methods: ['GET'])]
    public function getDonneesCalendrier(FloorRepository $floorRepo, BookingRepository $bookingRepo): JsonResponse
    {
        $floors = $floorRepo->findAll();
        $bookings = $bookingRepo->findAll();

        $floorsData = [];
        foreach ($floors as $floor) {
            $floorsData[] = [
                'id' => $floor->getId(),
                'name' => $floor->getName(),
                'basePrice' => $floor->getBasePrice(),
                // NOUVEAU : On transmet la valeur de la caution au front-end
                'deposit' => method_exists($floor, 'getDeposit') ? $floor->getDeposit() : 0,
            ];
        }

        $bookingsData = [];
        foreach ($bookings as $booking) {
            // NOUVEAU : On ne bloque le calendrier que si l'acompte est payé ou le séjour confirmé
            if (in_array($booking->getStatus(), ['ACOMPTE_PAYE', 'CONFIRMEE'])) {
                $bookedFloors = [];
                foreach ($booking->getBookingItems() as $item) {
                    $bookedFloors[] = $item->getFloor()->getId();
                }

                $bookingsData[] = [
                    'id' => $booking->getId(),
                    'startDate' => $booking->getStartDate()->format('Y-m-d'),
                    'endDate' => $booking->getEndDate()->format('Y-m-d'),
                    'floors' => $bookedFloors,
                ];
            }
        }

        return $this->json([
            'floors' => $floorsData,
            'bookings' => $bookingsData,
        ]);
    }

    // NOUVELLE ROUTE : Pour envoyer les saisons à Vue.js
    #[Route('/saisons', name: 'saisons', methods: ['GET'])]
    public function getSeasons(SeasonRepository $seasonRepo): JsonResponse
    {
        $seasons = $seasonRepo->findAll();
        $data = [];

        foreach ($seasons as $season) {
            $data[] = [
                'id' => $season->getId(),
                'name' => $season->getName(),
                'startDate' => $season->getStartDate()->format('Y-m-d'),
                'endDate' => $season->getEndDate()->format('Y-m-d'),
                'seasonPrice' => $season->getSeasonPrice(), // Le multiplicateur (ex: 1.2)
            ];
        }

        return $this->json($data);
    }

    #[Route('/reserver', name: 'reserver', methods: ['POST'])]
    public function reserver(Request $request, EntityManagerInterface $em, FloorRepository $floorRepo, SeasonRepository $seasonRepo, \App\Repository\ServiceRepository $serviceRepo): JsonResponse {
        $user = $this->getUser();
        if (!$user) {
            return $this->json(['error' => 'Vous devez être connecté pour réserver.'], 403);
        }

        $data = json_decode($request->getContent(), true);

        if (!isset($data['startDate'], $data['endDate'], $data['floors'])) {
            return $this->json(['error' => 'Données incomplètes.'], 400);
        }

        $startDate = new \DateTime($data['startDate']);
        $endDate = new \DateTime($data['endDate']);

        $limitDate = new \DateTime('+7 days');
        $limitDate->setTime(0, 0, 0);

        $checkStartDate = clone $startDate;
        $checkStartDate->setTime(0, 0, 0);

        if ($checkStartDate < $limitDate) {
            return $this->json(['error' => 'Les réservations doivent être effectuées au moins 7 jours à l\'avance.'], 400);
        }

        // --- CALCUL DU PRIX TOTAL ET DE LA CAUTION ---
        $calculatedTotalPrice = 0;
        $totalCaution = 0; // NOUVEAU : Initialisation de la caution
        $seasons = $seasonRepo->findAll();
        $currentDate = clone $startDate;

        // 1. Calcul du prix des nuitées selon la saison
        while ($currentDate < $endDate) {
            $modifier = 1.0;
            foreach ($seasons as $season) {
                if ($currentDate >= $season->getStartDate() && $currentDate <= $season->getEndDate()) {
                    $modifier = $season->getSeasonPrice();
                    break;
                }
            }
            foreach ($data['floors'] as $floorId) {
                $floor = $floorRepo->find($floorId);
                if ($floor) {
                    $calculatedTotalPrice += ($floor->getBasePrice() * $modifier);
                }
            }
            $currentDate->modify('+1 day');
        }

        // 2. Calcul de la caution (montant fixe, non multiplié par les nuits)
        foreach ($data['floors'] as $floorId) {
            $floor = $floorRepo->find($floorId);
            if ($floor && method_exists($floor, 'getDeposit') && $floor->getDeposit()) {
                $totalCaution += $floor->getDeposit();
            }
        }

        // 3. Ajout des services additionnels
        $selectedServiceIds = $data['services'] ?? [];
        $servicesTotalPrice = 0;
        foreach ($selectedServiceIds as $serviceId) {
            $service = $serviceRepo->find($serviceId);
            if ($service && (method_exists($service, 'isActive') ? $service->isActive() : $service->isIsActive())) {
                $servicesTotalPrice += $service->getPrice();
            }
        }
        $calculatedTotalPrice += $servicesTotalPrice;
        $acomptePrice = $calculatedTotalPrice * 0.30;

        // --- STRIPE SANS CRÉER DE RÉSERVATION ---
        \Stripe\Stripe::setApiKey($this->getParameter('stripe_secret_key'));

        // Préparation des lignes de paiement
        $lineItems = [
            [
                'price_data' => [
                    'currency' => 'eur',
                    'product_data' => [
                        'name' => 'Acompte (30%) - Location Chalet Gérardmer',
                        'description' => 'Séjour du ' . $startDate->format('d/m/Y') . ' au ' . $endDate->format('d/m/Y'),
                    ],
                    'unit_amount' => (int) round($acomptePrice * 100),
                ],
                'quantity' => 1,
            ]
        ];

        // S'il y a une caution, on l'ajoute comme une ligne séparée visible par le client
        if ($totalCaution > 0) {
            $lineItems[] = [
                'price_data' => [
                    'currency' => 'eur',
                    'product_data' => [
                        'name' => 'Caution de Garantie',
                        'description' => 'Restituée après état des lieux de fin de séjour.',
                    ],
                    'unit_amount' => (int) round($totalCaution * 100),
                ],
                'quantity' => 1,
            ];
        }

        try {
            $session = \Stripe\Checkout\Session::create([
                'payment_method_types' => ['card'],
                'line_items' => $lineItems, // On passe notre tableau de lignes dynamique
                'mode' => 'payment',
                'client_reference_id' => $user->getId(), // On passe l'ID user pour retrouver le client
                'metadata' => [
                    'type_paiement'  => 'nouvelle_reservation',
                    'start_date'     => $startDate->format('Y-m-d'),
                    'end_date'       => $endDate->format('Y-m-d'),
                    'total_price'    => $calculatedTotalPrice,
                    'deposit_amount' => $acomptePrice,
                    'caution_amount' => $totalCaution, // NOUVEAU : Transmission au Webhook
                    'floors'         => implode(',', $data['floors']),
                    'services'       => implode(',', $selectedServiceIds)
                ],
                'success_url' => 'http://127.0.0.1:8000/mon-compte?status=success',
                'cancel_url'  => 'http://127.0.0.1:8000/mon-compte?status=cancel'
            ]);

            return $this->json(['url' => $session->url], 200);

        } catch (\Exception $e) {
            return $this->json(['error' => 'Erreur Stripe : ' . $e->getMessage()], 500);
        }
    }

    #[Route('/reserver/{id}/payer-solde', name: 'payer_solde', methods: ['POST'])]
    #[IsGranted('ROLE_USER')]
    public function payerSolde(int $id, BookingRepository $bookingRepo): JsonResponse
    {
        $user = $this->getUser();
        $booking = $bookingRepo->find($id);

        // 1. Vérifications de sécurité
        if (!$booking || $booking->getUser() !== $user) {
            return $this->json(['error' => 'Réservation introuvable ou non autorisée.'], 403);
        }

        if ($booking->getStatus() !== 'ACOMPTE_PAYE') {
            return $this->json(['error' => 'Le solde de cette réservation ne peut pas être payé actuellement.'], 400);
        }

        // 2. Calcul du reste à payer réel
        // (Le "?? ($booking->getTotalPrice() * 0.30)" est une sécurité pour que tes vieilles réservations de test fonctionnent encore)
        $acompteDejaPaye = $booking->getDepositAmount() ?? ($booking->getTotalPrice() * 0.30);

        $soldePrice = $booking->getTotalPrice() - $acompteDejaPaye;

        Stripe::setApiKey($this->getParameter('stripe_secret_key'));

        try {
            $session = Session::create([
                'payment_method_types' => ['card'],
                'line_items' => [[
                    'price_data' => [
                        'currency' => 'eur',
                        'product_data' => [
                            'name' => 'Solde (70%) - Location Chalet Gérardmer',
                            'description' => 'Finalisation de votre séjour du ' . $booking->getStartDate()->format('d/m/Y'),
                        ],
                        'unit_amount' => (int) round($soldePrice * 100),
                    ],
                    'quantity' => 1,
                ]],
                'mode' => 'payment',
                'client_reference_id' => $booking->getId(),

                // On prévient le Webhook que cette fois, c'est le solde
                'metadata' => [
                    'type_paiement' => 'solde'
                ],

                'success_url' => 'http://127.0.0.1:8000/mon-compte?status=success',
                'cancel_url' => 'http://127.0.0.1:8000/api/reservation/annuler/' . $booking->getId()
            ]);

            return $this->json(['url' => $session->url], 200);

        } catch (\Exception $e) {
            return $this->json(['error' => 'Erreur Stripe : ' . $e->getMessage()], 500);
        }
    }

    #[Route('/mes-reservations', name: 'mes_reservations', methods: ['GET'])]
    #[IsGranted('ROLE_USER')]
    public function getMesReservations(BookingRepository $bookingRepo): JsonResponse
    {
        $user = $this->getUser();
        $bookings = $bookingRepo->findBy(['user' => $user], ['createdAt' => 'DESC']);

        $data = [];
        foreach ($bookings as $booking) {
            $floors = [];
            foreach ($booking->getBookingItems() as $item) {
                $floors[] = $item->getFloor()->getName();
            }

            $data[] = [
                'id' => $booking->getId(),
                'startDate' => $booking->getStartDate()->format('d/m/Y'),
                'endDate' => $booking->getEndDate()->format('d/m/Y'),
                'totalPrice' => $booking->getTotalPrice(),
                'depositAmount' => $booking->getDepositAmount(),
                'status' => $booking->getStatus(),
                'floors' => $floors,
                'createdAt' => $booking->getCreatedAt()->format('d/m/Y à H:i'),
            ];
        }

        return $this->json($data);
    }

    #[Route('/api/reservation/annuler/{id}', name: 'api_cancel_stripe', methods: ['GET'])]
    public function cancelStripePayment(Booking $booking, EntityManagerInterface $em): \Symfony\Component\HttpFoundation\RedirectResponse
    {
        // Si le client annule, la réservation est censée être encore "EN_ATTENTE"
        if ($booking->getStatus() === 'EN_ATTENTE') {
            // On supprime physiquement la réservation et ses options de la base de données
            $em->remove($booking);
            $em->flush();
        }

        // Ensuite, on redirige gentiment le client vers ton interface Vue.js
        return $this->redirect('http://127.0.0.1:8000/mon-compte?status=cancel');
    }

    #[Route('/admin/reservations', name: 'admin_reservations_list', methods: ['GET'])]
    #[IsGranted('ROLE_ADMIN')]
    public function getAllReservations(BookingRepository $bookingRepo): JsonResponse
    {
        $bookings = $bookingRepo->findBy([], ['createdAt' => 'DESC']);

        $data = [];
        foreach ($bookings as $booking) {
            $floors = [];
            foreach ($booking->getBookingItems() as $item) {
                $floors[] = $item->getFloor()->getName();
            }

            $data[] = [
                'id' => $booking->getId(),
                'clientName' => $booking->getUser()->getFirstName() . ' ' . $booking->getUser()->getLastName(),
                'clientEmail' => $booking->getUser()->getEmail(),
                'startDate' => $booking->getStartDate()->format('d/m/Y'),
                'endDate' => $booking->getEndDate()->format('d/m/Y'),
                'totalPrice' => $booking->getTotalPrice(),
                'status' => $booking->getStatus(),
                'floors' => $floors,
                'createdAt' => $booking->getCreatedAt()->format('d/m/Y à H:i'),
                'cautionAmount' => method_exists($booking, 'getCautionAmount') ? $booking->getCautionAmount() : 0,
                'isCautionRefunded' => method_exists($booking, 'isCautionRefunded') ? $booking->isCautionRefunded() : false,
            ];
        }

        return $this->json($data);
    }

    #[Route('/admin/reservations/{id}/status', name: 'admin_reservations_status', methods: ['POST'])]
    #[IsGranted('ROLE_ADMIN')]
    public function updateReservationStatus(
        int $id,
        BookingRepository $bookingRepo,
        Request $request,
        EntityManagerInterface $em,
        EmailService $emailService
    ): JsonResponse {
        $booking = $bookingRepo->find($id);

        if (!$booking) {
            return $this->json(['error' => 'Réservation introuvable.'], 404);
        }

        $data = json_decode($request->getContent(), true);

        if (!isset($data['status'])) {
            return $this->json(['error' => 'Statut manquant.'], 400);
        }

        $newStatus = $data['status'];
        $reason = $data['reason'] ?? null;

        // NOUVEAU : On vérifie si l'admin a cliqué sur le bouton avec remboursement
        $shouldRefund = $data['refund'] ?? false;

        if ($newStatus === 'ANNULEE') {
            // 1. GESTION DU REMBOURSEMENT STRIPE (Seulement si demandé)
            if ($shouldRefund && $booking->getStripePaymentIntentId()) {
                \Stripe\Stripe::setApiKey($this->getParameter('stripe_secret_key'));

                try {
                    // Création d'un remboursement total sur le paiement d'origine
                    \Stripe\Refund::create([
                        'payment_intent' => $booking->getStripePaymentIntentId(),
                    ]);
                } catch (\Stripe\Exception\ApiErrorException $e) {
                    return $this->json(['error' => 'Erreur lors du remboursement Stripe : ' . $e->getMessage()], 400);
                }
            }

            // 2. ENVOI DE L'EMAIL D'ANNULATION
            $emailService->sendCancellationEmail($booking->getUser(), $booking, $reason);
        }

        $booking->setStatus($newStatus);
        $em->flush();

        return $this->json(['message' => 'Le statut a bien été mis à jour.']);
    }

    #[Route('/contact', name: 'contact', methods: ['POST'])]
    public function envoyerMessage(Request $request, EntityManagerInterface $em): JsonResponse
    {
        $data = json_decode($request->getContent(), true);

        // 1. Protection Anti-Spam (Honeypot)
        if (!empty($data['phone_number_bot'])) {
            return $this->json(['message' => 'Message envoyé avec succès.'], 200);
        }

        // 2. Validation des données de base
        if (empty($data['email']) || empty($data['subject']) || empty($data['content'])) {
            return $this->json(['error' => 'Veuillez remplir tous les champs obligatoires.'], 400);
        }

        if (!filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
            return $this->json(['error' => 'Adresse email invalide.'], 400);
        }

        // --- NOUVEAU : Validation de la longueur du message ---
        if (strlen($data['content']) > 1000) {
            return $this->json(['error' => 'Votre message est trop long (maximum 1000 caractères).'], 400);
        }

        // 3. Création et sauvegarde de l'entité Contact
        $contact = new \App\Entity\Contact();
        $contact->setSenderEmail($data['email']);
        $contact->setSubject($data['subject']);
        $contact->setContent($data['content']);
        $contact->setCreatedAt(new \DateTimeImmutable());
        $contact->setIsRead(false);

        $em->persist($contact);
        $em->flush();

        return $this->json(['message' => 'Votre message a bien été envoyé. Nous vous répondrons rapidement !'], 200);
    }

    #[Route('/admin/contacts', name: 'admin_contacts_list', methods: ['GET'])]
    #[IsGranted('ROLE_ADMIN')]
    public function getMessagesContact(ContactRepository $contactRepo): JsonResponse
    {
        // On récupère tous les messages de la base de données, du plus récent au plus ancien
        $messages = $contactRepo->findBy([], ['createdAt' => 'DESC']);

        $data = [];
        foreach ($messages as $msg) {
            $data[] = [
                'id' => $msg->getId(),
                'email' => $msg->getSenderEmail(),
                'subject' => $msg->getSubject(),
                'content' => $msg->getContent(),
                'createdAt' => $msg->getCreatedAt()->format('d/m/Y à H:i'),
                'isRead' => $msg->isRead(),
            ];
        }

        return $this->json($data);
    }

    #[Route('/admin/contacts/{id}/read', name: 'admin_contact_mark_read', methods: ['POST'])]
    #[IsGranted('ROLE_ADMIN')]
    public function markAsRead(int $id, ContactRepository $contactRepo, EntityManagerInterface $em): JsonResponse
    {
        $message = $contactRepo->find($id);

        if (!$message) {
            return $this->json(['error' => 'Message introuvable.'], 404);
        }

        $message->setIsRead(true);
        $em->flush();

        return $this->json(['message' => 'Message marqué comme lu.']);
    }

    #[Route('/admin/gallery/upload', name: 'admin_gallery_upload', methods: ['POST'])]
    #[IsGranted('ROLE_ADMIN')]
    public function uploadImage(Request $request, EntityManagerInterface $em, FloorRepository $floorRepo): JsonResponse
    {
        // 1. On récupère les données envoyées par le Front-end (Vue.js)
        $file = $request->files->get('photo');
        $altText = $request->request->get('altText', '');
        $floorId = $request->request->get('floorId'); // NOUVEAU : On récupère l'ID de l'étage

        // 1. Vérifier si un fichier a bien été envoyé
        if (!$file) {
            return $this->json(['error' => 'Aucun fichier détecté.'], 400);
        }

        // 2. NOUVEAU : Vérifier si le fichier a été bloqué par les limites de PHP
        if (!$file->isValid()) {
            return $this->json([
                // getErrorMessage() renverra un message clair (ex: "Le fichier dépasse la directive upload_max_filesize")
                'error' => 'Erreur d\'envoi : ' . $file->getErrorMessage()
            ], 400);
        }

        // --- NOUVEAU : GESTION DE L'ÉTAGE ET TEXTE PAR DÉFAUT ---
        $floor = null;
        if ($floorId) {
            $floor = $floorRepo->find($floorId);

            // Si l'admin n'a pas tapé de texte, on en génère un joli par défaut basé sur l'étage
            if (empty(trim($altText)) && $floor) {
                if ($floor->getName() === 'Rez-de-chaussée') {
                    $altText = "Magnifique vue du Rez-de-chaussée du chalet";
                } elseif ($floor->getName() === '1er Étage') {
                    $altText = "Ambiance chaleureuse au 1er étage du chalet";
                } else {
                    $altText = "Photo de l'espace : " . $floor->getName();
                }
            }
        }

        // Si le champ est toujours vide (et qu'aucun étage n'est sélectionné), on met un fallback global
        if (empty(trim($altText))) {
            $altText = "Photo du chalet Gérardmer";
        }
        // --------------------------------------------------------

        // 2. On génère un nom de fichier unique
        $newFilename = uniqid() . '.' . $file->guessExtension();

        try {
            // 3. On déplace physiquement le fichier
            $file->move(
                $this->getParameter('gallery_directory'),
                $newFilename
            );
        } catch (\Exception $e) {
            return $this->json(['error' => 'Erreur lors de la sauvegarde du fichier.'], 500);
        }

        // 4. On crée l'entité pour la base de données
        $image = new \App\Entity\Image();
        $image->setFileName($newFilename);
        $image->setAltText($altText);
        $image->setPosition(0);

        // NOUVEAU : On lie l'image à l'étage s'il a été trouvé
        if ($floor) {
            $image->setFloor($floor);
        }

        $em->persist($image);
        $em->flush();

        return $this->json([
            'message' => 'Photo ajoutée à la galerie avec succès !',
            'image' => [
                'id' => $image->getId(),
                'fileName' => $newFilename,
                'altText' => $altText,
                'floor' => $floor ? $floor->getName() : null
            ]
        ], 200);
    }

    #[Route('/gallery', name: 'api_gallery_list', methods: ['GET'])]
    public function getGalleryImages(ImageRepository $imageRepo): JsonResponse
    {
        // On récupère les images triées par leur position
        $images = $imageRepo->findBy([], ['position' => 'ASC']);

        $data = [];
        foreach ($images as $image) {
            $data[] = [
                'id' => $image->getId(),
                'fileName' => $image->getFileName(),
                'altText' => $image->getAltText(),
                'url' => '/uploads/gallery/' . $image->getFileName(),
                'floorId' => $image->getFloor() ? $image->getFloor()->getId() : null,
                'floorName' => $image->getFloor() ? $image->getFloor()->getName() : 'Extérieur / Général'
            ];
        }

        return $this->json($data);
    }

    #[Route('/admin/gallery/{id}', name: 'admin_gallery_delete', methods: ['DELETE'])]
    #[IsGranted('ROLE_ADMIN')]
    public function deleteImage(int $id, ImageRepository $imageRepo, EntityManagerInterface $em): JsonResponse
    {
        $image = $imageRepo->find($id);

        if (!$image) {
            return $this->json(['error' => 'Image introuvable.'], 404);
        }

        // 1. On construit le chemin absolu vers le fichier physique
        $filePath = $this->getParameter('gallery_directory') . '/' . $image->getFileName();

        // 2. Si le fichier existe physiquement sur le disque, on l'efface
        if (file_exists($filePath)) {
            unlink($filePath);
        }

        // 3. On efface la ligne dans la base de données
        $em->remove($image);
        $em->flush();

        return $this->json(['message' => 'Image supprimée avec succès.']);
    }

    #[Route('/inscription', name: 'inscription', methods: ['POST'])]
    public function inscription(Request $request, UserPasswordHasherInterface $passwordHasher, EntityManagerInterface $em, EmailService $emailService): JsonResponse
    {
        $data = json_decode($request->getContent(), true);

        // 1. Validation basique des champs
        if (empty($data['email']) || empty($data['password']) || empty($data['first_name']) || empty($data['last_name'])) {
            return $this->json(['error' => 'Veuillez remplir tous les champs obligatoires.'], 400);
        }

        // 2. Vérification de la complexité du mot de passe (8 caractères, 1 majuscule, 1 chiffre)
        if (!preg_match('/^(?=.*[A-Z])(?=.*\d).{8,}$/', $data['password'])) {
            return $this->json(['error' => 'Le mot de passe doit contenir au moins 8 caractères, une majuscule et un chiffre.'], 400);
        }

        // 3. Vérifier si l'email existe déjà (Optionnel mais recommandé)
        $existingUser = $em->getRepository(User::class)->findOneBy(['email' => $data['email']]);
        if ($existingUser) {
            return $this->json(['error' => 'Cet email est déjà utilisé.'], 400);
        }

        // 4. Création de l'utilisateur
        $user = new User();
        $user->setEmail($data['email']);
        $user->setFirstName($data['first_name']);
        $user->setLastName($data['last_name']);
        $user->setRoles(['ROLE_USER']);
        $user->setCreatedAt(new \DateTime());
        $user->setIsActive(true);
        $user->setIsEmailAuthenticated(false);

        // 5. Hachage du mot de passe pour la sécurité
        $hashedPassword = $passwordHasher->hashPassword($user, $data['password']);
        $user->setPassword($hashedPassword);

        // NOUVEAU : Création d'un token unique de 40 caractères
        $token = bin2hex(random_bytes(20));
        $user->setVerificationToken($token);

        $emailService->sendRegistrationConfirmation($user);
        ;

        // 6. Sauvegarde en base de données
        $em->persist($user);
        $em->flush();

        return $this->json(['message' => 'Inscription réussie ! Veuillez vérifier votre boîte mail pour activer votre compte.'], 201);
    }

    #[Route('/verifier-email/{token}', name: 'api_verify_email', methods: ['GET'])]
    public function verifyUserEmail(string $token, EntityManagerInterface $em): \Symfony\Component\HttpFoundation\RedirectResponse
    {
        // On cherche l'utilisateur qui possède ce token précis
        $user = $em->getRepository(User::class)->findOneBy(['verificationToken' => $token]);

        if (!$user) {
            // Si le token est faux ou déjà utilisé, on redirige vers une erreur
            return $this->redirect('http://127.0.0.1:8000/login?error=invalid_token');
        }

        // On valide le compte !
        $user->setIsEmailAuthenticated(true);
        $user->setVerificationToken(null); // On efface le token pour qu'il ne soit plus réutilisable

        $em->flush();

        // On redirige vers ton interface Vue.js avec un message de succès
        return $this->redirect('http://127.0.0.1:8000/login?verified=success');
    }

    #[Route('/admin/saisons', name: 'admin_saisons_add', methods: ['POST'])]
    #[IsGranted('ROLE_ADMIN')]
    public function addSeason(Request $request, EntityManagerInterface $em): JsonResponse
    {
        $data = json_decode($request->getContent(), true);

        // Validation basique
        if (empty($data['name']) || empty($data['startDate']) || empty($data['endDate']) || empty($data['seasonPrice'])) {
            return $this->json(['error' => 'Veuillez remplir tous les champs.'], 400);
        }

        $season = new \App\Entity\Season();
        $season->setName($data['name']);
        $season->setStartDate(new \DateTime($data['startDate']));
        $season->setEndDate(new \DateTime($data['endDate']));
        $season->setSeasonPrice((float) $data['seasonPrice']);

        $em->persist($season);
        $em->flush();

        return $this->json(['message' => 'Nouvelle saison enregistrée avec succès.'], 201);
    }

    #[Route('/admin/saisons/{id}', name: 'admin_saisons_delete', methods: ['DELETE'])]
    #[IsGranted('ROLE_ADMIN')]
    public function deleteSeason(int $id, SeasonRepository $seasonRepo, EntityManagerInterface $em): JsonResponse
    {
        $season = $seasonRepo->find($id);

        if (!$season) {
            return $this->json(['error' => 'Saison introuvable.'], 404);
        }

        $em->remove($season);
        $em->flush();

        return $this->json(['message' => 'Saison supprimée avec succès.']);
    }

    #[Route('/profil', name: 'api_profil_get', methods: ['GET'])]
    #[IsGranted('ROLE_USER')]
    public function getProfil(): JsonResponse
    {
        $user = $this->getUser();

        return $this->json([
            'first_name' => $user->getFirstName(),
            'last_name' => $user->getLastName(),
            'email' => $user->getEmail(),
        ]);
    }

    #[Route('/profil/modifier', name: 'api_profil_modifier', methods: ['POST'])]
    #[IsGranted('ROLE_USER')]
    public function modifierProfil(
        Request $request,
        EntityManagerInterface $em,
        UserPasswordHasherInterface $passwordHasher,
        \App\Service\EmailService $emailService // <-- NOUVEAU : On injecte le service
    ): JsonResponse {
        $user = $this->getUser();
        $data = json_decode($request->getContent(), true);

        // Validation des champs obligatoires
        if (empty($data['first_name']) || empty($data['last_name']) || empty($data['email'])) {
            return $this->json(['error' => 'Veuillez remplir tous les champs obligatoires.'], 400);
        }

        $emailChanged = false; // On prépare un marqueur

        // Si l'email est modifié
        if ($data['email'] !== $user->getEmail()) {
            $existingUser = $em->getRepository(\App\Entity\User::class)->findOneBy(['email' => $data['email']]);
            if ($existingUser) {
                return $this->json(['error' => 'Cette adresse email est déjà utilisée.'], 400);
            }

            $user->setEmail($data['email']);
            $user->setIsEmailAuthenticated(false); // On repasse à false

            // --- NOUVEAU : On génère un nouveau token ---
            $token = bin2hex(random_bytes(20));
            $user->setVerificationToken($token);
            $emailChanged = true;
            // --------------------------------------------
        }

        $user->setFirstName($data['first_name']);
        $user->setLastName($data['last_name']);
        $user->setUpdatedAt(new \DateTime());

        // Si un nouveau mot de passe a été saisi
        if (!empty($data['password'])) {
            if (!preg_match('/^(?=.*[A-Z])(?=.*\d).{8,}$/', $data['password'])) {
                return $this->json(['error' => 'Le mot de passe doit contenir au moins 8 caractères, une majuscule et un chiffre.'], 400);
            }
            $hashedPassword = $passwordHasher->hashPassword($user, $data['password']);
            $user->setPassword($hashedPassword);
        }

        $em->flush();

        // --- NOUVEAU : On envoie l'email si nécessaire ---
        if ($emailChanged) {
            $emailService->sendEmailChangeConfirmation($user);
            return $this->json(['message' => 'Vos informations ont été mises à jour. Un email de confirmation a été envoyé à votre nouvelle adresse. Vous devrez le valider pour votre prochaine connexion.']);
        }

        return $this->json(['message' => 'Vos informations personnelles ont été mises à jour avec succès.']);
    }

    #[Route('/admin/users', name: 'admin_users_list', methods: ['GET'])]
    #[IsGranted('ROLE_ADMIN')]
    public function getAllUsers(\App\Repository\UserRepository $userRepo): JsonResponse
    {
        $users = $userRepo->findBy([], ['createdAt' => 'DESC']);
        $data = [];

        foreach ($users as $user) {
            $data[] = [
                'id' => $user->getId(),
                'first_name' => $user->getFirstName(),
                'last_name' => $user->getLastName(),
                'email' => $user->getEmail(),
                'roles' => $user->getRoles(),
                'isActive' => $user->isActive(), // Attention au nom du getter selon ton entité
                'createdAt' => $user->getCreatedAt() ? $user->getCreatedAt()->format('d/m/Y à H:i') : 'Inconnue',
                'lastLogAt' => $user->getLastLogAt() ? $user->getLastLogAt()->format('d/m/Y à H:i') : 'Jamais connecté',
            ];
        }

        return $this->json($data);
    }

    #[Route('/admin/users/{id}/toggle-active', name: 'admin_user_toggle_active', methods: ['POST'])]
    #[IsGranted('ROLE_ADMIN')]
    public function toggleUserActive(int $id, \App\Repository\UserRepository $userRepo, EntityManagerInterface $em): JsonResponse
    {
        $user = $userRepo->find($id);

        if (!$user) {
            return $this->json(['error' => 'Utilisateur introuvable.'], 404);
        }

        // Sécurité réglementaire : On empêche l'admin de se désactiver lui-même
        if ($user === $this->getUser()) {
            return $this->json(['error' => 'Vous ne pouvez pas désactiver votre propre compte administrateur.'], 400);
        }

        // CORRECTION ICI : On utilise isActive() au lieu de isIsActive()
        $user->setIsActive(!$user->isActive());
        $em->flush();

        $statusMessage = $user->isActive() ? 'compte réactivé' : 'compte désactivé / banni';
        return $this->json(['message' => "Le compte de {$user->getFirstName()} {$user->getLastName()} a bien été mis à jour ({$statusMessage})."]);
    }

    #[Route('/admin/reservations/block', name: 'admin_reservations_block', methods: ['POST'])]
    #[IsGranted('ROLE_ADMIN')]
    public function blockDatesManual(Request $request, EntityManagerInterface $em, FloorRepository $floorRepo): JsonResponse
    {
        $data = json_decode($request->getContent(), true);

        if (!isset($data['startDate'], $data['endDate'], $data['floors']) || empty($data['floors'])) {
            return $this->json(['error' => 'Veuillez remplir les dates et sélectionner au moins un étage.'], 400);
        }

        $startDate = new \DateTime($data['startDate']);
        $endDate = new \DateTime($data['endDate']);

        if ($startDate >= $endDate) {
            return $this->json(['error' => 'La date de début doit être antérieure à la date de fin.'], 400);
        }

        // Création de la réservation de blocage
        $booking = new Booking();
        $booking->setUser($this->getUser()); // Associé à l'admin connecté
        $booking->setStartDate($startDate);
        $booking->setEndDate($endDate);
        $booking->setStatus('CONFIRMEE'); // Confirmé d'office pour bloquer le calendrier
        $booking->setCreatedAt(new \DateTime());
        $booking->setTotalPrice(0); // Blocage manuel = 0€

        foreach ($data['floors'] as $floorId) {
            $floor = $floorRepo->find($floorId);
            if ($floor) {
                $item = new BookingItem();
                $item->setBooking($booking);
                $item->setFloor($floor);
                $item->setPriceAtBooking(0);
                $em->persist($item);
            }
        }

        $em->persist($booking);
        $em->flush();

        return $this->json(['message' => 'Les dates ont été bloquées avec succès sur le calendrier.']);
    }

    #[Route('/services', name: 'api_services_list', methods: ['GET'])]
    public function getServices(\App\Repository\ServiceRepository $serviceRepo): JsonResponse
    {
        $services = $serviceRepo->findAll();
        $data = [];

        foreach ($services as $service) {
            $data[] = [
                'id' => $service->getId(),
                'name' => $service->getName(),
                'description' => $service->getDescription(),
                'price' => $service->getPrice(),
                'isActive' => method_exists($service, 'isActive') ? $service->isActive() : $service->isIsActive(),
            ];
        }

        return $this->json($data);
    }

    #[Route('/admin/services', name: 'admin_services_add', methods: ['POST'])]
    #[IsGranted('ROLE_ADMIN')]
    public function addService(Request $request, EntityManagerInterface $em): JsonResponse
    {
        $data = json_decode($request->getContent(), true);

        if (empty($data['name']) || !isset($data['price'])) {
            return $this->json(['error' => 'Le nom et le prix sont obligatoires.'], 400);
        }

        $service = new \App\Entity\Service();
        $service->setName($data['name']);
        $service->setDescription($data['description'] ?? null);
        $service->setPrice((float) $data['price']);

        // On vérifie le nom généré par Symfony pour le setter
        if (method_exists($service, 'setIsActive')) {
            $service->setIsActive(true);
        } else {
            $service->setIsIsActive(true);
        }

        $em->persist($service);
        $em->flush();

        return $this->json(['message' => 'Le service a été ajouté avec succès.'], 201);
    }

    #[Route('/admin/services/{id}/toggle', name: 'admin_services_toggle', methods: ['POST'])]
    #[IsGranted('ROLE_ADMIN')]
    public function toggleService(int $id, \App\Repository\ServiceRepository $serviceRepo, EntityManagerInterface $em): JsonResponse
    {
        $service = $serviceRepo->find($id);

        if (!$service) {
            return $this->json(['error' => 'Service introuvable.'], 404);
        }

        // On vérifie dynamiquement le nom des méthodes générées par Symfony
        $currentStatus = method_exists($service, 'isActive') ? $service->isActive() : $service->isIsActive();
        $newStatus = !$currentStatus;

        if (method_exists($service, 'setIsActive')) {
            $service->setIsActive($newStatus);
        } else {
            $service->setIsIsActive($newStatus);
        }

        $em->flush();

        $statusMessage = $newStatus ? 'activé' : 'désactivé (il n\'apparaîtra plus pour les clients)';
        return $this->json(['message' => "Le service a bien été {$statusMessage}."]);
    }

    #[Route('/reservations/{id}/prolonger', name: 'api_reservation_prolonger', methods: ['POST'])]
    #[IsGranted('ROLE_USER')]
    public function prolongerReservation(
        int $id,
        Request $request,
        BookingRepository $bookingRepo,
        SeasonRepository $seasonRepo,
        EntityManagerInterface $em
    ): JsonResponse {
        $user = $this->getUser();
        $booking = $bookingRepo->find($id);

        if (!$booking || $booking->getUser() !== $user) {
            return $this->json(['error' => 'Réservation introuvable ou non autorisée.'], 403);
        }

        if ($booking->getStatus() !== 'ACOMPTE_PAYE') {
            return $this->json(['error' => 'Seules les réservations dont l\'acompte a été réglé peuvent être modifiées.'], 400);
        }

        $data = json_decode($request->getContent(), true);
        $newStartDateStr = $data['newStartDate'] ?? null;
        $newEndDateStr = $data['newEndDate'] ?? null;

        if (!$newStartDateStr && !$newEndDateStr) {
            return $this->json(['error' => 'Aucune nouvelle date fournie.'], 400);
        }

        $currentStartDate = clone $booking->getStartDate();
        $currentEndDate = clone $booking->getEndDate();

        // 1. ON CALCULE D'ABORD LES NOUVELLES DATES PROPOSÉES
        $proposedStartDate = $newStartDateStr ? new \DateTime($newStartDateStr) : $currentStartDate;
        $proposedEndDate = $newEndDateStr ? new \DateTime($newEndDateStr) : $currentEndDate;
        $today = new \DateTime('midnight');

        // 2. ENSUITE ON FAIT LA VÉRIFICATION DES 7 JOURS SUR LA DATE PROPOSÉE
        $limitDate = new \DateTime('+7 days');
        $limitDate->setTime(0, 0, 0);

        // ATTENTION : On clone bien $proposedStartDate ici, pas l'ancienne date !
        $checkStartDate = clone $proposedStartDate;
        $checkStartDate->setTime(0, 0, 0);

        if ($checkStartDate < $limitDate) {
            return $this->json(['error' => 'Les modifications de dates doivent être effectuées au moins 7 jours à l\'avance.'], 400);
        }

        // 3. Validations logiques de base
        if ($proposedStartDate < $today) {
            return $this->json(['error' => 'Vous ne pouvez pas réserver à une date passée.'], 400);
        }
        if ($newStartDateStr && $proposedStartDate >= $currentStartDate) {
            return $this->json(['error' => 'La nouvelle date d\'arrivée doit être avant la date actuelle.'], 400);
        }
        if ($newEndDateStr && $proposedEndDate <= $currentEndDate) {
            return $this->json(['error' => 'La nouvelle date de départ doit être après la date actuelle.'], 400);
        }

        // 2. Vérification des disponibilités sur la nouvelle période globale
        $bookedFloorsIds = [];
        foreach ($booking->getBookingItems() as $item) {
            $bookedFloorsIds[] = $item->getFloor()->getId();
        }

        $overlappingBookings = $bookingRepo->createQueryBuilder('b')
            ->where('b.id != :myBookingId') // On exclut la réservation actuelle
            ->andWhere('b.status IN (:statuses)')
            ->andWhere('b.startDate < :newEnd AND b.endDate > :newStart')
            ->setParameter('myBookingId', $booking->getId())
            ->setParameter('statuses', ['ACOMPTE_PAYE', 'CONFIRMEE'])
            ->setParameter('newStart', $proposedStartDate)
            ->setParameter('newEnd', $proposedEndDate)
            ->getQuery()
            ->getResult();

        foreach ($overlappingBookings as $overlap) {
            foreach ($overlap->getBookingItems() as $overlapItem) {
                if (in_array($overlapItem->getFloor()->getId(), $bookedFloorsIds)) {
                    return $this->json(['error' => 'Désolé, ces dates supplémentaires sont déjà réservées par un autre client.'], 400);
                }
            }
        }

        // 3. Calcul du supplément financier (Jours AVANT + Jours APRÈS)
        $seasons = $seasonRepo->findAll();
        $extraPrice = 0;

        // Fonction locale pour calculer le prix d'une période
        $calculatePeriodPrice = function(\DateTime $start, \DateTime $end) use ($seasons, $booking) {
            $price = 0;
            $current = clone $start;
            while ($current < $end) {
                $modifier = 1.0;
                foreach ($seasons as $season) {
                    if ($current >= $season->getStartDate() && $current <= $season->getEndDate()) {
                        $modifier = $season->getSeasonPrice();
                        break;
                    }
                }
                foreach ($booking->getBookingItems() as $item) {
                    $price += ($item->getFloor()->getBasePrice() * $modifier);
                }
                $current->modify('+1 day');
            }
            return $price;
        };

        if ($newStartDateStr) {
            $extraPrice += $calculatePeriodPrice($proposedStartDate, $currentStartDate);
        }
        if ($newEndDateStr) {
            $extraPrice += $calculatePeriodPrice($currentEndDate, $proposedEndDate);
        }

        // On calcule les 30% d'acompte sur le prix des nuits supplémentaires
        $extraDeposit = $extraPrice * 0.30;

        // 4. Initialisation du paiement Stripe (SANS modifier la base de données)
        \Stripe\Stripe::setApiKey($this->getParameter('stripe_secret_key'));

        try {
            $session = \Stripe\Checkout\Session::create([
                'payment_method_types' => ['card'],
                'line_items' => [[
                    'price_data' => [
                        'currency' => 'eur',
                        'product_data' => [
                            'name' => 'Complément d\'acompte (30%) - Modification de séjour',
                            'description' => 'Ajout de nuits pour le séjour au Chalet Gérardmer.',
                        ],
                        'unit_amount' => (int) round($extraDeposit * 100),
                    ],
                    'quantity' => 1,
                ]],
                'mode' => 'payment',
                'client_reference_id' => $booking->getId(),

                // Le secret de l'astuce : on stocke les futures dates ici !
                'metadata' => [
                    'type_paiement' => 'complement_acompte',
                    'new_start_date' => $proposedStartDate->format('Y-m-d'),
                    'new_end_date' => $proposedEndDate->format('Y-m-d'),
                    'extra_price' => $extraPrice,
                    'extra_deposit' => $extraDeposit
                ],

                'success_url' => 'http://127.0.0.1:8000/mon-compte?status=success',
                'cancel_url' => 'http://127.0.0.1:8000/mon-compte?status=cancel'
            ]);

            return $this->json([
                'message' => 'Redirection vers le paiement sécurisé...',
                'url' => $session->url
            ]);

        } catch (\Exception $e) {
            return $this->json(['error' => 'Erreur lors de la création du paiement Stripe : ' . $e->getMessage()], 500);
        }
    }

    #[Route('/mot-de-passe-oublie', name: 'api_forgot_password', methods: ['POST'])]
    public function forgotPassword(
        Request $request,
        EntityManagerInterface $em,
        \App\Service\EmailService $emailService
    ): JsonResponse {
        $data = json_decode($request->getContent(), true);

        if (empty($data['email'])) {
            return $this->json(['error' => 'Veuillez fournir une adresse email.'], 400);
        }

        $user = $em->getRepository(\App\Entity\User::class)->findOneBy(['email' => $data['email']]);

        // Même si l'utilisateur n'existe pas, on renvoie un succès (sécurité pour éviter qu'un pirate devine les vrais emails)
        if ($user) {
            // Création du token et de sa date d'expiration (valable 1 heure)
            $token = bin2hex(random_bytes(20));
            $user->setResetToken($token);
            $user->setResetTokenExpiresAt((new \DateTime())->modify('+1 hour'));

            $em->flush();

            $emailService->sendPasswordResetEmail($user);
        }

        return $this->json(['message' => 'Si cette adresse existe, un email vous a été envoyé.']);
    }

    #[Route('/reinitialiser-mot-de-passe/{token}', name: 'api_reset_password', methods: ['POST'])]
    public function resetPassword(
        string $token,
        Request $request,
        EntityManagerInterface $em,
        UserPasswordHasherInterface $passwordHasher
    ): JsonResponse {
        $user = $em->getRepository(\App\Entity\User::class)->findOneBy(['resetToken' => $token]);

        // Vérification si le token existe et n'est pas expiré
        if (!$user || $user->getResetTokenExpiresAt() < new \DateTime()) {
            return $this->json(['error' => 'Ce lien est invalide ou a expiré.'], 400);
        }

        $data = json_decode($request->getContent(), true);

        if (empty($data['password']) || !preg_match('/^(?=.*[A-Z])(?=.*\d).{8,}$/', $data['password'])) {
            return $this->json(['error' => 'Le mot de passe doit contenir au moins 8 caractères, une majuscule et un chiffre.'], 400);
        }

        // On modifie le mot de passe et on nettoie les tokens
        $user->setPassword($passwordHasher->hashPassword($user, $data['password']));
        $user->setResetToken(null);
        $user->setResetTokenExpiresAt(null);

        $em->flush();

        return $this->json(['message' => 'Votre mot de passe a été modifié avec succès.']);
    }

    // Récupérer les étages et leurs prix pour l'admin
    #[Route('/admin/floors', name: 'admin_floors_list', methods: ['GET'])]
    #[IsGranted('ROLE_ADMIN')]
    public function getAdminFloors(FloorRepository $floorRepo): JsonResponse
    {
        $floors = $floorRepo->findAll();
        $data = [];

        foreach ($floors as $floor) {
            $data[] = [
                'id' => $floor->getId(),
                'name' => $floor->getName(),
                'basePrice' => $floor->getBasePrice(),
                'description' => method_exists($floor, 'getDescription') ? $floor->getDescription() : '',
                'capacity' => method_exists($floor, 'getCapacity') ? $floor->getCapacity() : 0,
                'deposit' => method_exists($floor, 'getDeposit') ? $floor->getDeposit() : 0,
            ];
        }

        return $this->json($data);
    }

    // Sauvegarder les modifications de prix/caution
    #[Route('/admin/floors/{id}/edit', name: 'admin_floors_edit', methods: ['POST'])]
    #[IsGranted('ROLE_ADMIN')]
    public function editFloorPrices(int $id, Request $request, FloorRepository $floorRepo, EntityManagerInterface $em): JsonResponse
    {
        $floor = $floorRepo->find($id);

        if (!$floor) {
            return $this->json(['error' => 'Étage introuvable.'], 404);
        }

        $data = json_decode($request->getContent(), true);

        if (isset($data['basePrice'])) {
            $floor->setBasePrice((float) $data['basePrice']);
        }

        if (isset($data['deposit']) && method_exists($floor, 'setDeposit')) {
            $floor->setDeposit((float) $data['deposit']);
        }

        $em->flush();

        return $this->json(['message' => 'Tarifs mis à jour avec succès.']);
    }

    #[Route('/admin/reservations/{id}/rembourser-caution', name: 'admin_reservations_refund_caution', methods: ['POST'])]
    #[IsGranted('ROLE_ADMIN')]
    public function rembourserCaution(int $id, BookingRepository $bookingRepo, EntityManagerInterface $em): JsonResponse
    {
        $booking = $bookingRepo->find($id);

        if (!$booking) {
            return $this->json(['error' => 'Réservation introuvable.'], 404);
        }

        if ($booking->isCautionRefunded()) {
            return $this->json(['error' => 'La caution de cette réservation a déjà été remboursée.'], 400);
        }

        if (!$booking->getStripePaymentIntentId() || !$booking->getCautionAmount() || $booking->getCautionAmount() <= 0) {
            return $this->json(['error' => 'Impossible de procéder : aucun paiement Stripe ou montant de caution valide trouvé.'], 400);
        }

        \Stripe\Stripe::setApiKey($this->getParameter('stripe_secret_key'));

        try {
            // Remboursement partiel ciblé uniquement sur la valeur de la caution
            \Stripe\Refund::create([
                'payment_intent' => $booking->getStripePaymentIntentId(),
                'amount' => (int) round($booking->getCautionAmount() * 100), // Stripe attend des centimes
            ]);

            $booking->setIsCautionRefunded(true);
            $em->flush();

            return $this->json(['message' => 'La caution a été remboursée avec succès via Stripe.']);

        } catch (\Stripe\Exception\ApiErrorException $e) {
            return $this->json(['error' => 'Erreur Stripe lors du remboursement : ' . $e->getMessage()], 400);
        }
    }

    // Sauvegarder les modifications d'un étage
    #[Route('/admin/floors/{id}/edit', name: 'admin_floors_edit', methods: ['POST'])]
    #[IsGranted('ROLE_ADMIN')]
    public function editFloor(int $id, Request $request, FloorRepository $floorRepo, EntityManagerInterface $em): JsonResponse
    {
        $floor = $floorRepo->find($id);

        if (!$floor) {
            return $this->json(['error' => 'Étage introuvable.'], 404);
        }

        $data = json_decode($request->getContent(), true);

        if (isset($data['name'])) {
            $floor->setName($data['name']);
        }
        if (isset($data['description']) && method_exists($floor, 'setDescription')) {
            $floor->setDescription($data['description']);
        }
        if (isset($data['capacity']) && method_exists($floor, 'setCapacity')) {
            $floor->setCapacity((int) $data['capacity']);
        }
        if (isset($data['basePrice'])) {
            $floor->setBasePrice((float) $data['basePrice']);
        }
        if (isset($data['deposit']) && method_exists($floor, 'setDeposit')) {
            $floor->setDeposit((float) $data['deposit']);
        }

        $em->flush();

        return $this->json(['message' => 'Étage mis à jour avec succès.']);
    }

    #[Route('/activities', name: 'api_activities_list', methods: ['GET'])]
    public function getActivities(\App\Repository\ActivityRepository $activityRepo): JsonResponse
    {
        $activities = $activityRepo->findAll();
        $data = [];

        foreach ($activities as $activity) {
            $data[] = [
                'id' => $activity->getId(),
                'title' => $activity->getTitle(),
                'description' => $activity->getDescription(),
                'address' => $activity->getAddress(),
                // On suppose que tes images seront sauvegardées dans public/uploads/activities
                'imageUrl' => '/uploads/activities/' . $activity->getImageFilename(),
            ];
        }

        return $this->json($data);
    }

    #[Route('/admin/activities/upload', name: 'admin_activities_add', methods: ['POST'])]
    #[IsGranted('ROLE_ADMIN')]
    public function addActivity(Request $request, EntityManagerInterface $em): JsonResponse
    {
        $file = $request->files->get('photo');
        $title = $request->request->get('title');
        $description = $request->request->get('description');
        $address = $request->request->get('address');

        if (!$file || !$title || !$description) {
            return $this->json(['error' => 'La photo, le titre et la description sont obligatoires.'], 400);
        }

        // Crée le dossier s'il n'existe pas
        $uploadsDirectory = $this->getParameter('kernel.project_dir') . '/public/uploads/activities';
        if (!file_exists($uploadsDirectory)) {
            mkdir($uploadsDirectory, 0777, true);
        }

        $filename = md5(uniqid()) . '.' . $file->guessExtension();

        try {
            $file->move($uploadsDirectory, $filename);
        } catch (\Exception $e) {
            return $this->json(['error' => 'Erreur lors de la sauvegarde de l\'image.'], 500);
        }

        $activity = new \App\Entity\Activity();
        $activity->setTitle($title);
        $activity->setDescription($description);
        $activity->setAddress($address);
        $activity->setImageFilename($filename);

        $em->persist($activity);
        $em->flush();

        return $this->json(['message' => 'L\'activité a été ajoutée avec succès !']);
    }

    #[Route('/admin/activities/{id}', name: 'admin_activities_delete', methods: ['DELETE'])]
    #[IsGranted('ROLE_ADMIN')]
    public function deleteActivity(int $id, \App\Repository\ActivityRepository $activityRepo, EntityManagerInterface $em): JsonResponse
    {
        $activity = $activityRepo->find($id);

        if (!$activity) {
            return $this->json(['error' => 'Activité introuvable.'], 404);
        }

        $imagePath = $this->getParameter('kernel.project_dir') . '/public/uploads/activities/' . $activity->getImageFilename();
        if (file_exists($imagePath)) {
            unlink($imagePath);
        }

        $em->remove($activity);
        $em->flush();

        return $this->json(['message' => 'Activité supprimée avec succès.']);
    }

    #[Route('/reviews', name: 'api_reviews_list', methods: ['GET'])]
    public function getReviews(\App\Repository\ReviewRepository $reviewRepo): JsonResponse
    {
        // On récupère uniquement les avis validés par l'admin (isApproved = true)
        // et on les trie du plus récent au plus ancien (DESC)
        $reviews = $reviewRepo->findBy(['isApproved' => true], ['createdAt' => 'DESC']);
        $data = [];

        foreach ($reviews as $review) {
            $data[] = [
                'id' => $review->getId(),
                'rating' => $review->getRating(),
                'comment' => $review->getComment(),
                // On s'assure de ne pas faire d'erreur si un avis n'a pas d'auteur lié
                'authorName' => $review->getAuthor() ? $review->getAuthor()->getFirstName() : 'Client anonyme',
                'date' => $review->getCreatedAt()->format('d/m/Y'),
            ];
        }

        return $this->json($data);
    }

    #[Route('/reviews/submit', name: 'api_reviews_submit', methods: ['POST'])]
    #[IsGranted('ROLE_USER')] // Blocage de sécurité : Seuls les utilisateurs connectés peuvent poster
    public function submitReview(Request $request, EntityManagerInterface $em): JsonResponse
    {
        $user = $this->getUser();

        // Récupération des données JSON envoyées par ton futur composant Vue.js
        $data = json_decode($request->getContent(), true);
        $rating = $data['rating'] ?? null;
        $comment = $data['comment'] ?? null;

        if (!$rating || !$comment) {
            return $this->json(['error' => 'La note et le commentaire sont obligatoires.'], 400);
        }

        // Création et remplissage de l'entité
        $review = new Review();
        $review->setRating((int) $rating);
        $review->setComment(htmlspecialchars($comment)); // Protection basique contre les failles XSS
        $review->setCreatedAt(new \DateTimeImmutable());
        $review->setIsApproved(false); // Mis sur false par défaut pour que tu puisses le valider avant affichage
        $review->setAuthor($user);

        // Sauvegarde dans la base de données
        $em->persist($review);
        $em->flush();

        return $this->json(['message' => 'Votre avis a bien été enregistré. Il sera visible après validation par l\'administrateur.']);
    }

    // 1. Récupérer TOUS les avis pour l'admin (les validés et ceux en attente)
    #[Route('/admin/reviews', name: 'api_admin_reviews_list', methods: ['GET'])]
    #[IsGranted('ROLE_ADMIN')]
    public function getAdminReviews(\App\Repository\ReviewRepository $reviewRepo): JsonResponse
    {
        $reviews = $reviewRepo->findBy([], ['createdAt' => 'DESC']);
        $data = [];

        foreach ($reviews as $review) {
            $data[] = [
                'id' => $review->getId(),
                'rating' => $review->getRating(),
                'comment' => $review->getComment(),
                'authorName' => $review->getAuthor() ? $review->getAuthor()->getFirstName() . ' ' . $review->getAuthor()->getLastName() : 'Client anonyme',
                'date' => $review->getCreatedAt()->format('d/m/Y H:i'),
                'isApproved' => $review->isApproved(),
            ];
        }

        return $this->json($data);
    }

    // 2. Valider (ou masquer) un avis
    #[Route('/admin/reviews/{id}/toggle', name: 'api_admin_reviews_toggle', methods: ['POST'])]
    #[IsGranted('ROLE_ADMIN')]
    public function toggleReview(int $id, \App\Repository\ReviewRepository $reviewRepo, EntityManagerInterface $em): JsonResponse
    {
        $review = $reviewRepo->find($id);
        if (!$review) {
            return $this->json(['error' => 'Avis introuvable'], 404);
        }

        // On inverse le statut (si c'est false ça devient true, et inversement)
        $review->setIsApproved(!$review->isApproved());
        $em->flush();

        return $this->json(['message' => 'Statut de l\'avis mis à jour.']);
    }

    // 3. Supprimer un avis définitivement
    #[Route('/admin/reviews/{id}', name: 'api_admin_reviews_delete', methods: ['DELETE'])]
    #[IsGranted('ROLE_ADMIN')]
    public function deleteReview(int $id, \App\Repository\ReviewRepository $reviewRepo, EntityManagerInterface $em): JsonResponse
    {
        $review = $reviewRepo->find($id);
        if (!$review) {
            return $this->json(['error' => 'Avis introuvable'], 404);
        }

        $em->remove($review);
        $em->flush();

        return $this->json(['message' => 'Avis supprimé avec succès.']);
    }
}


